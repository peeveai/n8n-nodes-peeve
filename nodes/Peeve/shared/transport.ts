import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INode,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

export const BASE_URL = 'https://api.peeve.ai/v1';
export const DOCS_URL = 'https://docs.peeve.ai';

/** Retries after the first attempt, for 429 and 5xx. Every call is a GET, so a retry is safe. */
export const MAX_RETRIES = 3;
/** Longest single wait. A longer Retry-After stops the node instead of holding the workflow open. */
export const MAX_WAIT_SECONDS = 60;

interface PeeveErrorBody {
	type?: string;
	code?: string;
	message?: string;
	param?: string;
}

/** 1s, 2s, 4s ... when the API gives no Retry-After. */
const backoffSeconds = (attempt: number) => Math.min(2 ** attempt, 30);

function header(headers: IDataObject | undefined, name: string): string | undefined {
	if (!headers) return undefined;
	const v = headers[name.toLowerCase()] ?? headers[name];
	if (v === undefined || v === null) return undefined;
	return Array.isArray(v) ? String(v[0]) : String(v);
}

function retryAfterSeconds(headers: IDataObject | undefined): number | undefined {
	const v = header(headers, 'retry-after');
	if (v === undefined) return undefined;
	const n = Number(v);
	return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function asObject(body: unknown): IDataObject {
	if (body && typeof body === 'object' && !Array.isArray(body)) return body as IDataObject;
	if (typeof body === 'string' && body.trim().startsWith('{')) {
		try {
			return JSON.parse(body) as IDataObject;
		} catch {
			return { raw: body };
		}
	}
	return body === undefined || body === null || body === '' ? {} : { raw: body as string };
}

/** Build the n8n error for a Peeve error response. Branches on `code`, then `type`. */
export function peeveError(
	ctx: IExecuteFunctions,
	statusCode: number,
	body: IDataObject,
	itemIndex: number | undefined,
	extra?: { retryAfter?: number },
): NodeApiError {
	const err = (body.error ?? {}) as PeeveErrorBody;
	const code = err.code ?? err.type ?? `http_${statusCode}`;
	const apiMessage = err.message ?? `Peeve answered with HTTP ${statusCode}.`;
	const requestId = typeof body.request_id === 'string' ? body.request_id : undefined;
	const ref = `Code: ${code}.${requestId ? ` Request ID: ${requestId}.` : ''}`;

	let message = apiMessage;
	let description = `${ref} If this keeps happening, send the request ID to support@peeve.ai.`;

	if (statusCode === 401) {
		message = 'Peeve did not accept the credential';
		description = `${apiMessage} Use a personal token (pv_ut_...) from Settings > Personal tokens in the Peeve API credential. ${ref}`;
	} else if (code === 'unknown_endpoint') {
		message = 'This operation is not available on the Peeve API yet';
		description = `Peeve answered that the endpoint does not exist. It is being rolled out; try again after the next Peeve release. ${ref}`;
	} else if (statusCode === 404) {
		message = 'Not found in this Peeve workspace';
		description = `Check the ID. Records from another workspace look the same as records that do not exist. ${ref}`;
	} else if (code === 'insufficient_role') {
		message = 'Your Peeve role cannot do this';
		description = `${apiMessage} The personal token acts with its owner's live role. ${ref}`;
	} else if (code === 'plan_required') {
		message = 'This needs a higher Peeve plan';
		description = `${apiMessage} ${ref}`;
	} else if (statusCode === 400) {
		message = `Peeve did not accept the request: ${apiMessage}`;
		description = `${err.param ? `Check the '${err.param}' field. ` : ''}${ref}`;
	} else if (statusCode === 429) {
		message = 'Peeve rate limit reached';
		const waited =
			extra?.retryAfter !== undefined && extra.retryAfter > MAX_WAIT_SECONDS
				? ` Peeve asked to wait ${extra.retryAfter} seconds, longer than the node waits (${MAX_WAIT_SECONDS}).`
				: '';
		description = `${apiMessage}${waited} All /v1 calls share one limit per token. Add a Wait node or run less often. ${ref}`;
	} else if (statusCode >= 500) {
		message = 'Peeve is temporarily unavailable';
		description = `${apiMessage} The node retried ${MAX_RETRIES} times. Try again in a few minutes. ${ref}`;
	}

	return new NodeApiError(ctx.getNode(), body as JsonObject, {
		message,
		description,
		httpCode: String(statusCode),
		itemIndex,
	});
}

/** Drop undefined, null, empty strings and empty arrays: Peeve rejects unknown or blank parameters. */
export function compact(qs: IDataObject): IDataObject {
	const out: IDataObject = {};
	for (const [key, value] of Object.entries(qs)) {
		if (value === undefined || value === null) continue;
		if (typeof value === 'string' && value.trim() === '') continue;
		if (Array.isArray(value) && value.length === 0) continue;
		out[key] = typeof value === 'string' ? value.trim() : value;
	}
	return out;
}

/** One GET to the Peeve API, with retries on 429 (honouring Retry-After) and 5xx. */
export async function peeveRequest(
	this: IExecuteFunctions,
	path: string,
	qs: IDataObject = {},
	itemIndex?: number,
): Promise<IDataObject> {
	const options: IHttpRequestOptions = {
		method: 'GET',
		url: `${BASE_URL}${path}`,
		qs: compact(qs),
		headers: { Accept: 'application/json' },
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	};

	let attempt = 0;
	for (;;) {
		let statusCode: number;
		let body: IDataObject;
		let headers: IDataObject | undefined;
		try {
			const res = (await this.helpers.httpRequestWithAuthentication.call(
				this,
				'peeveApi',
				options,
			)) as { statusCode: number; body: unknown; headers?: IDataObject };
			statusCode = res.statusCode;
			body = asObject(res.body);
			headers = res.headers;
		} catch (error) {
			if (attempt < MAX_RETRIES) {
				await sleep(backoffSeconds(attempt) * 1000);
				attempt++;
				continue;
			}
			throw new NodeApiError(this.getNode(), error as JsonObject, {
				message: 'Could not reach the Peeve API',
				description: `Check the network connection from n8n to ${BASE_URL}, then run the node again.`,
				itemIndex,
			});
		}

		if (statusCode >= 200 && statusCode < 300) return body;

		const retryAfter = retryAfterSeconds(headers);
		const retryable = statusCode === 429 || statusCode >= 500;
		if (!retryable || attempt >= MAX_RETRIES) {
			throw peeveError(this, statusCode, body, itemIndex);
		}
		const wait = retryAfter ?? (statusCode === 429 ? 1 : backoffSeconds(attempt));
		if (wait > MAX_WAIT_SECONDS) {
			throw peeveError(this, statusCode, body, itemIndex, { retryAfter: wait });
		}
		await sleep(wait * 1000);
		attempt++;
	}
}

export interface PageShape {
	/** Records on one page. */
	items: (body: IDataObject) => IDataObject[];
	/** The cursor for the next page, or null on the last page. */
	nextCursor: (body: IDataObject) => string | null;
	/** Largest page the endpoint accepts. */
	maxPageSize: number;
}

/** The standard /v1 list envelope: `{ data: [...], has_more, next_cursor }`. */
export const LIST_ENVELOPE: PageShape = {
	items: (b) => (Array.isArray(b.data) ? (b.data as IDataObject[]) : []),
	nextCursor: (b) =>
		b.has_more === true && typeof b.next_cursor === 'string' ? b.next_cursor : null,
	maxPageSize: 200,
};

/**
 * Walk a cursor-paged endpoint. With `limit` set, each page asks only for what is still
 * needed and the walk stops once it has that many.
 */
export async function peevePaginate(
	this: IExecuteFunctions,
	path: string,
	qs: IDataObject,
	returnAll: boolean,
	limit: number,
	itemIndex: number,
	shape: PageShape = LIST_ENVELOPE,
): Promise<IDataObject[]> {
	const out: IDataObject[] = [];
	let cursor: string | null = null;
	do {
		const wanted = returnAll ? shape.maxPageSize : Math.min(shape.maxPageSize, limit - out.length);
		const body: IDataObject = await peeveRequest.call(
			this,
			path,
			{ ...qs, limit: wanted, cursor: cursor ?? undefined },
			itemIndex,
		);
		const page = shape.items(body);
		out.push(...(returnAll ? page : page.slice(0, limit - out.length)));
		cursor = page.length > 0 ? shape.nextCursor(body) : null;
	} while (cursor && (returnAll || out.length < limit));
	return out;
}

/** Keep n8n errors as they are (they carry the HTTP context); wrap anything else. */
export function asNodeError(
	node: INode,
	error: unknown,
	itemIndex?: number,
): NodeApiError | NodeOperationError {
	if (error instanceof NodeApiError || error instanceof NodeOperationError) return error;
	return new NodeOperationError(node, error as Error, { itemIndex });
}
