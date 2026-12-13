import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import {
	contactId,
	createdAfter,
	createdBefore,
	filtersCollection,
	getId,
	idField,
	order,
	paginationFields,
	readListParams,
	sessionId,
	toQuery,
} from '../shared/fields';
import { peevePaginate, peeveRequest } from '../shared/transport';

const R = 'lead';

export const leadOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [R] } },
	options: [
		{
			name: 'Get',
			value: 'get',
			description: 'Get one lead',
			action: 'Get a lead',
		},
		{
			name: 'Get Many',
			value: 'getAll',
			description: 'List the visitors the agent qualified',
			action: 'Get many leads',
		},
	],
	default: 'getAll',
};

export const leadFields: INodeProperties[] = [
	idField(R, 'get', 'Lead'),
	...paginationFields(R, 'getAll'),
	filtersCollection(R, 'getAll', [
		{
			displayName: 'Company',
			name: 'company',
			type: 'string',
			default: '',
		},
		contactId,
		createdAfter,
		createdBefore,
		{
			displayName: 'Email',
			name: 'email',
			type: 'string',
			placeholder: 'name@email.com',
			default: '',
		},
		order,
		{
			displayName: 'Research Status',
			name: 'research_status',
			type: 'options',
			default: 'done',
			options: [
				{ name: 'Done', value: 'done' },
				{ name: 'Low Confidence', value: 'low_confidence' },
				{ name: 'Pending', value: 'pending' },
				{ name: 'Skipped', value: 'skipped' },
			],
		},
		sessionId,
		{
			displayName: 'Sort By',
			name: 'sort',
			type: 'options',
			default: 'created_at',
			options: [
				{ name: 'Created At', value: 'created_at' },
				{ name: 'Score', value: 'score' },
				{ name: 'Updated At', value: 'updated_at' },
			],
		},
		{
			displayName: 'Status',
			name: 'status',
			type: 'options',
			default: 'new',
			options: [
				{ name: 'Converted', value: 'converted' },
				{ name: 'Disqualified', value: 'disqualified' },
				{ name: 'New', value: 'new' },
				{ name: 'Qualified', value: 'qualified' },
			],
		},
	]),
];

export async function executeLead(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject[]> {
	if (operation === 'get') {
		const body = await peeveRequest.call(this, `/leads/${getId(this, i)}`, {}, i);
		return [(body.data ?? {}) as IDataObject];
	}
	const { returnAll, limit, filters } = readListParams(this, i);
	return await peevePaginate.call(this, '/leads', toQuery(filters), returnAll, limit, i);
}
