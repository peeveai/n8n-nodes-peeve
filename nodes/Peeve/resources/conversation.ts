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
	show,
	toQuery,
} from '../shared/fields';
import { peevePaginate, peeveRequest } from '../shared/transport';

const R = 'conversation';

export const conversationOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [R] } },
	options: [
		{
			name: 'Get',
			value: 'get',
			description: 'Get one conversation with its transcript',
			action: 'Get a conversation',
		},
		{
			name: 'Get Many',
			value: 'getAll',
			description: 'List conversations with the agent, newest first',
			action: 'Get many conversations',
		},
	],
	default: 'getAll',
};

export const conversationFields: INodeProperties[] = [
	idField(R, 'get', 'Conversation'),
	{
		displayName: 'Include Transcript',
		name: 'includeTranscript',
		type: 'boolean',
		default: true,
		displayOptions: show(R, ['get']),
		description: 'Whether to return the messages of the conversation',
	},
	...paginationFields(R, 'getAll'),
	filtersCollection(R, 'getAll', [
		{
			displayName: 'Channel',
			name: 'channel',
			type: 'options',
			default: 'agent',
			options: [
				{ name: 'Agent (Widget)', value: 'agent' },
				{ name: 'Email', value: 'email' },
				{ name: 'Human', value: 'human' },
				{ name: 'Instagram', value: 'instagram' },
				{ name: 'Messenger', value: 'messenger' },
				{ name: 'WhatsApp', value: 'whatsapp' },
			],
		},
		{
			displayName: 'Completed',
			name: 'completed',
			type: 'boolean',
			default: true,
			description: 'Whether the conversation reached the outcome the person wanted',
		},
		contactId,
		createdAfter,
		createdBefore,
		{
			displayName: 'Intent Class',
			name: 'intent_class',
			type: 'options',
			default: 'answer',
			options: [
				{ name: 'Answer', value: 'answer' },
				{ name: 'Do', value: 'do' },
				{ name: 'Escalate', value: 'escalate' },
				{ name: 'Show', value: 'show' },
			],
			description: 'How the agent handled the request',
		},
		{ ...order, description: 'Sort by start time' },
		{
			displayName: 'Kind',
			name: 'session_kind',
			type: 'options',
			default: 'support',
			options: [
				{ name: 'Retention', value: 'retention' },
				{ name: 'Support', value: 'support' },
			],
		},
		{
			displayName: 'Resolution',
			name: 'resolution',
			type: 'options',
			default: 'solved',
			options: [
				{ name: 'Abandoned', value: 'abandoned' },
				{ name: 'Partial', value: 'partial' },
				{ name: 'Solved', value: 'solved' },
				{ name: 'Unsolved', value: 'unsolved' },
			],
		},
		{
			displayName: 'Voice Used',
			name: 'voice_used',
			type: 'boolean',
			default: true,
			description: 'Whether the person used voice in the conversation',
		},
	]),
];

export async function executeConversation(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject[]> {
	if (operation === 'get') {
		const body = await peeveRequest.call(this, `/sessions/${getId(this, i)}`, {}, i);
		const data = { ...((body.data ?? {}) as IDataObject) };
		if (this.getNodeParameter('includeTranscript', i, true) === false) delete data.transcript;
		return [data];
	}
	const { returnAll, limit, filters } = readListParams(this, i);
	return await peevePaginate.call(this, '/sessions', toQuery(filters), returnAll, limit, i);
}
