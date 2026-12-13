import { NodeApiError, sleep } from 'n8n-workflow';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PeeveApi } from '../credentials/PeeveApi.credentials';
import { compact } from '../nodes/Peeve/shared/transport';
import { toQuery } from '../nodes/Peeve/shared/fields';
import { fail, fakeContext, list, ok, rows, run } from './helpers';

vi.mock('n8n-workflow', async (importOriginal) => {
	const actual = await importOriginal<typeof import('n8n-workflow')>();
	return { ...actual, sleep: vi.fn(async () => {}) };
});

const sleepMock = vi.mocked(sleep);
beforeEach(() => sleepMock.mockClear());

const API = 'https://api.peeve.ai/v1';
const ID = '3f2b8c1e-5d4a-4f7b-9c2e-1a6d8e0f4b21';

describe('credential', () => {
	it('sends the personal token as a Bearer header and tests with GET /v1/usage', () => {
		const c = new PeeveApi();
		expect(c.name).toBe('peeveApi');
		expect(c.authenticate.properties.headers?.Authorization).toBe(
			'=Bearer {{$credentials.apiKey}}',
		);
		expect(c.test.request.baseURL).toBe(API);
		expect(c.test.request.url).toBe('/usage');
		expect(c.test.request.qs).toBeUndefined();
	});
});

describe('query parameters', () => {
	it('never sends empty values, because Peeve rejects blank or unknown parameters', () => {
		expect(compact({ a: '', b: undefined, c: null, d: [], e: ' x ', f: false, g: 0 })).toEqual({
			e: 'x',
			f: false,
			g: 0,
		});
	});

	it('turns date filters into ISO 8601', () => {
		expect(toQuery({ created_after: '2026-12-01T10:00:00.000Z', status: 'new' })).toEqual({
			created_after: '2026-12-01T10:00:00.000Z',
			status: 'new',
		});
		expect(toQuery({ starts_before: '2026-12-01T10:00:00+02:00' })).toEqual({
			starts_before: '2026-12-01T08:00:00.000Z',
		});
	});
});

describe('get one record', () => {
	it.each([
		['conversation', '/sessions'],
		['lead', '/leads'],
		['appointment', '/meetings'],
	])('%s get unwraps data', async (resource, path) => {
		const { ctx, calls } = fakeContext({
			params: { resource, operation: 'get', id: ` ${ID} ` },
			responses: [ok({ object: resource, data: { id: ID, object: resource } })],
		});
		const out = await run(ctx);
		expect(out).toEqual([{ json: { id: ID, object: resource }, pairedItem: { item: 0 } }]);
		expect(calls[0]).toMatchObject({
			credential: 'peeveApi',
			method: 'GET',
			url: `${API}${path}/${ID}`,
			qs: {},
		});
	});

	it('drops the transcript when Include Transcript is off', async () => {
		const { ctx } = fakeContext({
			params: { resource: 'conversation', operation: 'get', id: ID, includeTranscript: false },
			responses: [ok({ data: { id: ID, transcript: [{ body: 'hi' }] } })],
		});
		const out = await run(ctx);
		expect(out[0].json).toEqual({ id: ID });
	});
});

describe('get many', () => {
	const params = (resource: string, extra: Record<string, unknown>) => ({
		resource,
		operation: 'getAll',
		filters: {},
		...extra,
	});

	it('Return All follows next_cursor until has_more is false', async () => {
		const { ctx, calls } = fakeContext({
			params: params('conversation', {
				returnAll: true,
				filters: { channel: 'whatsapp', completed: false },
			}),
			responses: [
				list(rows('session', 0, 200), 'c1'),
				list(rows('session', 200, 200), 'c2'),
				list(rows('session', 400, 3), null),
			],
		});
		const out = await run(ctx);
		expect(out).toHaveLength(403);
		expect(calls.map((c) => [c.url, c.qs.limit, c.qs.cursor])).toEqual([
			[`${API}/sessions`, 200, undefined],
			[`${API}/sessions`, 200, 'c1'],
			[`${API}/sessions`, 200, 'c2'],
		]);
		expect(calls[0].qs).toMatchObject({ channel: 'whatsapp', completed: false });
	});

	it('a Limit asks each page only for what is left', async () => {
		const { ctx, calls } = fakeContext({
			params: params('lead', {
				returnAll: false,
				limit: 250,
				filters: { status: 'qualified', sort: 'score' },
			}),
			responses: [list(rows('lead', 0, 200), 'c1'), list(rows('lead', 200, 50), 'c2')],
		});
		const out = await run(ctx);
		expect(out).toHaveLength(250);
		expect(calls.map((c) => c.qs.limit)).toEqual([200, 50]);
		expect(calls[1].qs).toMatchObject({ status: 'qualified', sort: 'score', cursor: 'c1' });
	});

	it('stops on an empty page even if the API says there is more', async () => {
		const { ctx, calls } = fakeContext({
			params: params('appointment', { returnAll: true }),
			responses: [list([], 'c1')],
		});
		expect(await run(ctx)).toEqual([]);
		expect(calls).toHaveLength(1);
		expect(calls[0].url).toBe(`${API}/meetings`);
	});

	it('satisfaction responses page like any list', async () => {
		const { ctx, calls } = fakeContext({
			params: {
				resource: 'analytics',
				operation: 'getSatisfaction',
				returnAll: false,
				limit: 5,
				filters: { kind: 'nps' },
			},
			responses: [list(rows('nps', 0, 5), 'c1')],
		});
		expect(await run(ctx)).toHaveLength(5);
		expect(calls[0]).toMatchObject({ url: `${API}/satisfaction`, qs: { kind: 'nps', limit: 5 } });
	});
});

describe('analytics', () => {
	it.each([
		['getOverview', '/overview', {}],
		['getUsage', '/usage', {}],
		['getChurn', '/analytics/churn', { range: '90' }],
	])('%s calls %s', async (operation, path, qs) => {
		const { ctx, calls } = fakeContext({
			params: { resource: 'analytics', operation, range: '90' },
			responses: [ok({ data: { plan: 'growth' } })],
		});
		const out = await run(ctx);
		expect(out[0].json).toEqual({ plan: 'growth' });
		expect(calls[0]).toMatchObject({ url: `${API}${path}`, qs });
	});

	it('Get Report sends section and range and labels the output', async () => {
		const { ctx, calls } = fakeContext({
			params: { resource: 'analytics', operation: 'getReport', section: 'nps', range: '7' },
			responses: [ok({ object: 'analytics', data: { score: 42 } })],
		});
		const out = await run(ctx);
		expect(calls[0]).toMatchObject({ url: `${API}/analytics`, qs: { section: 'nps', range: '7' } });
		expect(out[0].json).toEqual({ section: 'nps', range_days: 7, score: 42 });
	});

	it('Get Page Stats reads routes and the cursor from inside data, 50 per page', async () => {
		const page = (n: number, next: string | null) =>
			ok({
				data: {
					range_days: 30,
					routes: rows('route', n, n === 0 ? 50 : 10),
					has_more: next !== null,
					next_cursor: next,
				},
			});
		const { ctx, calls } = fakeContext({
			params: { resource: 'analytics', operation: 'getPageStats', range: '30', returnAll: true },
			responses: [page(0, 'r1'), page(50, null)],
		});
		const out = await run(ctx);
		expect(out).toHaveLength(60);
		expect(calls.map((c) => [c.url, c.qs.limit, c.qs.cursor, c.qs.range])).toEqual([
			[`${API}/analytics/routes`, 50, undefined, '30'],
			[`${API}/analytics/routes`, 50, 'r1', '30'],
		]);
	});
});

describe('errors and retries', () => {
	const getLead = { resource: 'lead', operation: 'get', id: ID };

	it('429 waits for Retry-After and retries', async () => {
		const { ctx, calls } = fakeContext({
			params: getLead,
			responses: [
				fail(429, 'rate_limit_error', 'rate_limited', 'Too many requests.', { 'retry-after': '3' }),
				ok({ data: { id: ID } }),
			],
		});
		const out = await run(ctx);
		expect(out[0].json.id).toBe(ID);
		expect(calls).toHaveLength(2);
		expect(sleepMock).toHaveBeenCalledWith(3000);
	});

	it('429 with a Retry-After over 60 seconds stops without waiting', async () => {
		const { ctx, calls } = fakeContext({
			params: getLead,
			responses: [
				fail(429, 'rate_limit_error', 'rate_limited', 'Too many requests.', {
					'retry-after': '600',
				}),
			],
		});
		const err = await run(ctx).catch((e) => e);
		expect(err).toBeInstanceOf(NodeApiError);
		expect(err.message).toBe('Peeve rate limit reached');
		expect(err.description).toContain('600 seconds');
		expect(sleepMock).not.toHaveBeenCalled();
		expect(calls).toHaveLength(1);
	});

	it('5xx retries 3 times with backoff, then fails with the request ID', async () => {
		const { ctx, calls } = fakeContext({
			params: getLead,
			responses: () => fail(503, 'api_error', 'unavailable', 'Unavailable.'),
		});
		const err = await run(ctx).catch((e) => e);
		expect(err.message).toBe('Peeve is temporarily unavailable');
		expect(err.description).toContain('req_test123');
		expect(calls).toHaveLength(4);
		expect(sleepMock.mock.calls.map((c) => c[0])).toEqual([1000, 2000, 4000]);
	});

	it.each([
		[401, 'authentication_error', 'invalid_credential', 'Peeve did not accept the credential'],
		[403, 'invalid_request_error', 'insufficient_role', 'Your Peeve role cannot do this'],
		[403, 'invalid_request_error', 'plan_required', 'This needs a higher Peeve plan'],
		[404, 'not_found_error', 'resource_not_found', 'Not found in this Peeve workspace'],
		[
			404,
			'not_found_error',
			'unknown_endpoint',
			'This operation is not available on the Peeve API yet',
		],
	])('%s %s is not retried and explains itself', async (status, type, code, message) => {
		const { ctx, calls } = fakeContext({
			params: getLead,
			responses: [fail(status, type, code, 'x')],
		});
		const err = await run(ctx).catch((e) => e);
		expect(err.message).toBe(message);
		expect(calls).toHaveLength(1);
	});

	it('400 names the bad parameter', async () => {
		const { ctx } = fakeContext({
			params: getLead,
			responses: [fail(400, 'invalid_request_error', 'invalid_id', 'Not a UUID.', {}, 'id')],
		});
		const err = await run(ctx).catch((e) => e);
		expect(err.message).toBe('Peeve did not accept the request: Not a UUID.');
		expect(err.description).toContain("'id'");
	});

	it('Continue On Fail keeps going with an error item per failed input', async () => {
		const { ctx } = fakeContext({
			params: getLead,
			items: [{ json: {} }, { json: {} }],
			continueOnFail: true,
			responses: [
				fail(404, 'not_found_error', 'resource_not_found', 'x'),
				ok({ data: { id: ID } }),
			],
		});
		const out = await run(ctx);
		expect(out).toEqual([
			{ json: { error: 'Not found in this Peeve workspace' }, pairedItem: { item: 0 } },
			{ json: { id: ID }, pairedItem: { item: 1 } },
		]);
	});
});
