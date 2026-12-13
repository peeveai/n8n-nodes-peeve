import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class PeeveApi implements ICredentialType {
	name = 'peeveApi';

	displayName = 'Peeve API';

	icon: Icon = {
		light: 'file:../nodes/Peeve/peeve.svg',
		dark: 'file:../nodes/Peeve/peeve.dark.svg',
	};

	documentationUrl = 'https://docs.peeve.ai/authentication/credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Personal Token',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'e.g. pv_ut_...',
			description:
				'Create one in Peeve under Settings > Personal tokens. It starts with pv_ut_ and acts with your own workspace role. The workspace secret key (sk_) and the publishable key (pk_) do not work here.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	// GET /v1/usage takes no parameters and works with every role.
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.peeve.ai/v1',
			url: '/usage',
			method: 'GET',
		},
		rules: [
			{
				type: 'responseCode',
				properties: {
					value: 401,
					message:
						'Peeve did not accept this token. Use a personal token (pv_ut_...) from Settings > Personal tokens.',
				},
			},
		],
	};
}
