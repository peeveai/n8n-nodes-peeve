import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';

export const show = (resource: string, operation: string[]) => ({
	show: { resource: [resource], operation },
});

/** Return All plus Limit for a Get Many operation. */
export function paginationFields(resource: string, operation: string): INodeProperties[] {
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			displayOptions: show(resource, [operation]),
			description: 'Whether to return all results or only up to a given limit',
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			typeOptions: { minValue: 1 },
			default: 50,
			displayOptions: {
				show: { resource: [resource], operation: [operation], returnAll: [false] },
			},
			description: 'Max number of results to return',
		},
	];
}

/** A required ID field for a Get operation. */
export function idField(resource: string, operation: string, label: string): INodeProperties {
	return {
		displayName: `${label} ID`,
		name: 'id',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 3f2b8c1e-5d4a-4f7b-9c2e-1a6d8e0f4b21',
		displayOptions: show(resource, [operation]),
		description: `Peeve's ID for the ${label.toLowerCase()}, a UUID`,
	};
}

export const createdAfter: INodeProperties = {
	displayName: 'Created After',
	name: 'created_after',
	type: 'dateTime',
	default: '',
	description: 'Only return records created after this time',
};

export const createdBefore: INodeProperties = {
	displayName: 'Created Before',
	name: 'created_before',
	type: 'dateTime',
	default: '',
	description: 'Only return records created before this time',
};

export const order: INodeProperties = {
	displayName: 'Order',
	name: 'order',
	type: 'options',
	default: 'desc',
	options: [
		{ name: 'Newest First', value: 'desc' },
		{ name: 'Oldest First', value: 'asc' },
	],
};

export const contactId: INodeProperties = {
	displayName: 'Contact ID',
	name: 'contact_id',
	type: 'string',
	default: '',
	description: "Peeve's ID for the contact, a UUID",
};

export const sessionId: INodeProperties = {
	displayName: 'Conversation ID',
	name: 'session_id',
	type: 'string',
	default: '',
	description: "Peeve's ID for the conversation (session), a UUID",
};

export const range: INodeProperties = {
	displayName: 'Range',
	name: 'range',
	type: 'options',
	default: '30',
	options: [
		{ name: 'Last 7 Days', value: '7' },
		{ name: 'Last 30 Days', value: '30' },
		{ name: 'Last 90 Days', value: '90' },
	],
	description: 'Window to report on',
};

/** The "Filters" collection for one Get Many operation, sorted by name. */
export function filtersCollection(
	resource: string,
	operation: string,
	options: INodeProperties[],
): INodeProperties {
	return {
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show(resource, [operation]),
		options: [...options].sort((a, b) => a.displayName.localeCompare(b.displayName)),
	};
}

/** Read Return All, Limit and Filters for a Get Many item. */
export function readListParams(
	ctx: IExecuteFunctions,
	i: number,
): { returnAll: boolean; limit: number; filters: IDataObject } {
	const returnAll = ctx.getNodeParameter('returnAll', i, false) as boolean;
	const limit = returnAll
		? 0
		: Math.max(1, Math.floor(Number(ctx.getNodeParameter('limit', i, 50))));
	const filters = ctx.getNodeParameter('filters', i, {}) as IDataObject;
	return { returnAll, limit, filters };
}

/** Peeve takes ISO 8601 timestamps; n8n may hand back a Luxon-style string without a zone. */
export function toQuery(filters: IDataObject): IDataObject {
	const out: IDataObject = {};
	for (const [k, v] of Object.entries(filters)) {
		if ((k.endsWith('_after') || k.endsWith('_before')) && typeof v === 'string' && v) {
			const d = new Date(v);
			out[k] = Number.isNaN(d.getTime()) ? v : d.toISOString();
		} else {
			out[k] = v;
		}
	}
	return out;
}

export function getId(ctx: IExecuteFunctions, i: number): string {
	return encodeURIComponent(String(ctx.getNodeParameter('id', i)).trim());
}
