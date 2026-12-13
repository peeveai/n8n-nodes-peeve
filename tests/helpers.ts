import type { IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { vi } from 'vitest';
import { Peeve } from '../nodes/Peeve/Peeve.node';

export interface FakeResponse {
	statusCode: number;
	body: unknown;
	headers?: IDataObject;
}

export const ok = (body: IDataObject, headers: IDataObject = {}): FakeResponse => ({
	statusCode: 200,
	body: { request_id: 'req_ok', ...body },
	headers,
});

export const list = (data: IDataObject[], next: string | null): FakeResponse =>
	ok({ object: 'list', data, has_more: next !== null, next_cursor: next });

export const fail = (
	statusCode: number,
	type: string,
	code: string,
	message: string,
	headers: IDataObject = {},
	param?: string,
): FakeResponse => ({
	statusCode,
	body: { error: { type, code, message, ...(param ? { param } : {}) }, request_id: 'req_test123' },
	headers,
});

export interface Call {
	credential: string;
	method: string;
	url: string;
	qs: IDataObject;
}

type Params = Record<string, unknown> | ((itemIndex: number) => Record<string, unknown>);

/** A minimal IExecuteFunctions. Responses are served in order; each request is recorded. */
export function fakeContext(opts: {
	params: Params;
	responses: FakeResponse[] | ((call: Call, n: number) => FakeResponse);
	items?: INodeExecutionData[];
	continueOnFail?: boolean;
}) {
	const calls: Call[] = [];
	const queue = Array.isArray(opts.responses) ? [...opts.responses] : null;
	const items = opts.items ?? [{ json: {} }];

	const httpRequestWithAuthentication = vi.fn(async (credential: string, req: IDataObject) => {
		const call: Call = JSON.parse(
			JSON.stringify({ credential, method: req.method, url: req.url, qs: req.qs ?? {} }),
		);
		calls.push(call);
		const res = queue
			? queue.shift()
			: (opts.responses as (c: Call, n: number) => FakeResponse)(call, calls.length - 1);
		if (!res) throw new Error(`No fake response left for call ${calls.length}: ${call.url}`);
		return { statusCode: res.statusCode, body: res.body, headers: res.headers ?? {} };
	});

	const ctx = {
		getInputData: () => items,
		getNodeParameter: (name: string, itemIndex: number, fallback?: unknown) => {
			const p = typeof opts.params === 'function' ? opts.params(itemIndex) : opts.params;
			return name in p ? p[name] : fallback;
		},
		getNode: () => ({
			id: 'node-1',
			name: 'Peeve',
			type: '@peeve/n8n-nodes-peeve.peeve',
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		}),
		continueOnFail: () => opts.continueOnFail === true,
		helpers: { httpRequestWithAuthentication },
	} as unknown as IExecuteFunctions;

	return { ctx, calls };
}

export async function run(ctx: IExecuteFunctions) {
	const [out] = await new Peeve().execute.call(ctx);
	return out;
}

export const rows = (prefix: string, from: number, count: number): IDataObject[] =>
	Array.from({ length: count }, (_, k) => ({ id: `${prefix}_${from + k}`, object: prefix }));
