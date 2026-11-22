import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class FlatverifyApi implements ICredentialType {
	name = 'flatverifyApi';

	displayName = 'Flatverify API';

	icon: Icon = { light: 'file:../icons/flatverify.svg', dark: 'file:../icons/flatverify.dark.svg' };

	documentationUrl = 'https://github.com/argorant/n8n-nodes-flatverify?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'fv_...',
			description:
				'Your Flatverify API key. Create one in Flatverify under API keys (app.flatverify.com/api-keys).',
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

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://app.flatverify.com',
			url: '/api/v1/account',
			method: 'GET',
		},
	};
}
