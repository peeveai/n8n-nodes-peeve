import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import {
	contactId,
	createdAfter,
	createdBefore,
	filtersCollection,
	order,
	paginationFields,
	range,
	readListParams,
	sessionId,
	show,
	toQuery,
} from '../shared/fields';
import type { PageShape } from '../shared/transport';
import { peevePaginate, peeveRequest } from '../shared/transport';

const R = 'analytics';

/** GET /v1/analytics/routes nests its page inside `data`, 50 rows at most. */
export const ROUTE_STATS_PAGE: PageShape = {
	items: (b) => {
		const data = (b.data ?? {}) as IDataObject;
		return Array.isArray(data.routes) ? (data.routes as IDataObject[]) : [];
	},
	nextCursor: (b) => {
		const data = (b.data ?? {}) as IDataObject;
		return data.has_more === true && typeof data.next_cursor === 'string' ? data.next_cursor : null;
	},
	maxPageSize: 50,
};

export const analyticsOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [R] } },
	options: [
		{
			name: 'Get Churn',
			value: 'getChurn',
			description:
				'Cancel attempts, how many were saved, where people try to leave and the at-risk contacts. Needs the Scale plan.',
			action: 'Get churn analytics',
		},
		{
			name: 'Get Credit Usage',
			value: 'getUsage',
			description: 'Credits used and left this period, broken down by channel',
			action: 'Get credit usage',
		},
		{
			name: 'Get Overview',
			value: 'getOverview',
			description:
				'The dashboard home screen as data: sessions per day, what Peeve handled, self-serve rate, savings and open hand-offs',
			action: 'Get the dashboard overview',
		},
		{
			name: 'Get Page Stats',
			value: 'getPageStats',
			description: 'Each mapped page with its sessions, stuck rate and drift, highest drift first',
			action: 'Get page stats',
		},
		{
			name: 'Get Report',
			value: 'getReport',
			description: 'One tab of the Analytics page, such as value, intents, channels, NPS or CSAT',
			action: 'Get an analytics report',
		},
		{
			name: 'Get Satisfaction Responses',
			value: 'getSatisfaction',
			description: 'NPS and CSAT answers from end users',
			action: 'Get satisfaction responses',
		},
	],
	default: 'getOverview',
};

export const analyticsFields: INodeProperties[] = [
	{
		displayName: 'Report',
		name: 'section',
		type: 'options',
		default: 'value',
		displayOptions: show(R, ['getReport']),
		options: [
			{
				name: 'Channels',
				value: 'channels',
				description: 'Sessions per channel',
			},
			{
				name: 'Conversion',
				value: 'conversion',
				description: 'Visitors who became users',
			},
			{
				name: 'CSAT',
				value: 'csat',
				description: 'Percent positive and number of responses',
			},
			{
				name: 'Intents',
				value: 'intents',
				description: 'Volume, completion and trend per intent',
			},
			{
				name: 'NPS',
				value: 'nps',
				description: 'Score, promoters, passives, detractors and responses',
			},
			{
				name: 'Paths',
				value: 'paths',
				description: 'How many requests were answered, shown, done or escalated',
			},
			{
				name: 'Resolution Time',
				value: 'resolution_time',
				description: 'How long conversations take to resolve',
			},
			{
				name: 'Routes',
				value: 'routes',
				description: 'Per page: volume, stuck, stuck rate and drift',
			},
			{
				name: 'Usage',
				value: 'usage',
				description: 'Most clicked controls, plan interest, pages and daily activity',
			},
			{
				name: 'Value',
				value: 'value',
				description:
					'Sessions, self-served, hand-offs, deflection rate, hours and money saved and ROI, with the previous window',
			},
		],
	},
	{ ...range, displayOptions: show(R, ['getReport', 'getChurn', 'getPageStats']) },
	...paginationFields(R, 'getPageStats'),
	...paginationFields(R, 'getSatisfaction'),
	filtersCollection(R, 'getSatisfaction', [
		contactId,
		createdAfter,
		createdBefore,
		{
			displayName: 'Kind',
			name: 'kind',
			type: 'options',
			default: 'nps',
			options: [
				{ name: 'CSAT', value: 'csat' },
				{ name: 'NPS', value: 'nps' },
			],
		},
		order,
		sessionId,
	]),
];

export async function executeAnalytics(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject[]> {
	const data = (body: IDataObject) => [(body.data ?? {}) as IDataObject];
	const rangeValue = () => this.getNodeParameter('range', i, '30') as string;

	switch (operation) {
		case 'getOverview':
			return data(await peeveRequest.call(this, '/overview', {}, i));
		case 'getUsage':
			return data(await peeveRequest.call(this, '/usage', {}, i));
		case 'getReport': {
			const section = this.getNodeParameter('section', i) as string;
			const report = data(
				await peeveRequest.call(this, '/analytics', { section, range: rangeValue() }, i),
			)[0];
			return [{ section, range_days: Number(rangeValue()), ...report }];
		}
		case 'getChurn':
			return data(await peeveRequest.call(this, '/analytics/churn', { range: rangeValue() }, i));
		case 'getPageStats': {
			const { returnAll, limit } = readListParams(this, i);
			return await peevePaginate.call(
				this,
				'/analytics/routes',
				{ range: rangeValue() },
				returnAll,
				limit,
				i,
				ROUTE_STATS_PAGE,
			);
		}
		case 'getSatisfaction': {
			const { returnAll, limit, filters } = readListParams(this, i);
			return await peevePaginate.call(this, '/satisfaction', toQuery(filters), returnAll, limit, i);
		}
		default:
			throw new NodeOperationError(
				this.getNode(),
				`The operation '${operation}' is not supported for analytics`,
				{ itemIndex: i },
			);
	}
}
