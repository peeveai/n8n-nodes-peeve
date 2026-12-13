import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { analyticsFields, analyticsOperations, executeAnalytics } from './resources/analytics';
import {
	appointmentFields,
	appointmentOperations,
	executeAppointment,
} from './resources/appointment';
import {
	conversationFields,
	conversationOperations,
	executeConversation,
} from './resources/conversation';
import { executeLead, leadFields, leadOperations } from './resources/lead';
import { asNodeError } from './shared/transport';

type Executor = (this: IExecuteFunctions, operation: string, i: number) => Promise<IDataObject[]>;

const EXECUTORS: Record<string, Executor> = {
	analytics: executeAnalytics,
	appointment: executeAppointment,
	conversation: executeConversation,
	lead: executeLead,
};

export class Peeve implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Peeve',
		name: 'peeve',
		icon: { light: 'file:peeve.svg', dark: 'file:peeve.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Read Peeve conversations, appointments, leads and analytics',
		defaults: {
			name: 'Peeve',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'peeveApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Analytics', value: 'analytics' },
					{ name: 'Appointment', value: 'appointment' },
					{ name: 'Conversation', value: 'conversation' },
					{ name: 'Lead', value: 'lead' },
				],
				default: 'conversation',
			},
			conversationOperations,
			appointmentOperations,
			leadOperations,
			analyticsOperations,
			...conversationFields,
			...appointmentFields,
			...leadFields,
			...analyticsFields,
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const run = EXECUTORS[resource];
				if (!run) {
					throw new NodeOperationError(
						this.getNode(),
						`The resource '${resource}' is not supported`,
						{
							itemIndex: i,
						},
					);
				}
				const records = await run.call(this, operation, i);
				returnData.push(...records.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				throw asNodeError(this.getNode(), error, i);
			}
		}

		return [returnData];
	}
}
