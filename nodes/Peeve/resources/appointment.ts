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

const R = 'appointment';

export const appointmentOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [R] } },
	options: [
		{
			name: 'Get',
			value: 'get',
			description: 'Get one booked appointment with its pre-qualification answers',
			action: 'Get an appointment',
		},
		{
			name: 'Get Many',
			value: 'getAll',
			description: 'List appointments prospects booked through Peeve',
			action: 'Get many appointments',
		},
	],
	default: 'getAll',
};

export const appointmentFields: INodeProperties[] = [
	idField(R, 'get', 'Appointment'),
	...paginationFields(R, 'getAll'),
	filtersCollection(R, 'getAll', [
		contactId,
		createdAfter,
		createdBefore,
		{
			displayName: 'Lead ID',
			name: 'lead_id',
			type: 'string',
			default: '',
			description: "Peeve's ID for the lead, a UUID",
		},
		order,
		{
			displayName: 'Provider',
			name: 'provider',
			type: 'options',
			default: 'calcom',
			options: [
				{ name: 'Cal.com', value: 'calcom' },
				{ name: 'Calendly', value: 'calendly' },
				{ name: 'Other', value: 'other' },
			],
		},
		sessionId,
		{
			displayName: 'Starts After',
			name: 'starts_after',
			type: 'dateTime',
			default: '',
			description: 'Only return appointments that start after this time',
		},
		{
			displayName: 'Starts Before',
			name: 'starts_before',
			type: 'dateTime',
			default: '',
			description: 'Only return appointments that start before this time',
		},
		{
			displayName: 'Status',
			name: 'status',
			type: 'options',
			default: 'scheduled',
			options: [
				{ name: 'Canceled', value: 'canceled' },
				{ name: 'Completed', value: 'completed' },
				{ name: 'No Show', value: 'no_show' },
				{ name: 'Scheduled', value: 'scheduled' },
			],
		},
	]),
];

export async function executeAppointment(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject[]> {
	if (operation === 'get') {
		const body = await peeveRequest.call(this, `/meetings/${getId(this, i)}`, {}, i);
		return [(body.data ?? {}) as IDataObject];
	}
	const { returnAll, limit, filters } = readListParams(this, i);
	return await peevePaginate.call(this, '/meetings', toQuery(filters), returnAll, limit, i);
}
