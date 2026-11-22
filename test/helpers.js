'use strict';
// A small stand-in for the n8n execute context: parameters per item, recorded HTTP calls, scripted answers.
// Tests never reach the network: outgoing sockets throw, and waits are skipped.
const path = require('node:path');
const net = require('node:net');

net.Socket.prototype.connect = function () {
	throw new Error('tests must not open network connections');
};
globalThis.fetch = async () => {
	throw new Error('tests must not call fetch');
};
const dist = (p) => require(path.join(__dirname, '..', 'dist', p));

const waits = [];
dist('nodes/Flatverify/shared/transport.js').timing.sleep = async (ms) => {
	waits.push(ms);
};

function fakeNode() {
	return { id: 'test', name: 'Flatverify', type: 'n8n-nodes-flatverify.flatverify', typeVersion: 1, position: [0, 0], parameters: {} };
}

/**
 * params: object of parameter values (same for every item) or a function (name, itemIndex) => value.
 * answer: function (options, callNumber) => { statusCode, body, headers } for each HTTP call.
 */
function fakeContext({ params, items = [{ json: {} }], answer, continueOnFail = false }) {
	const calls = [];
	const get = typeof params === 'function' ? params : (name) => params[name];
	return {
		calls,
		getInputData: () => items,
		getNode: fakeNode,
		continueOnFail: () => continueOnFail,
		getNodeParameter(name, itemIndex, fallback) {
			const value = get(name, itemIndex);
			return value === undefined ? fallback : value;
		},
		helpers: {
			async httpRequestWithAuthentication(credential, options) {
				calls.push({ credential, ...options });
				return answer(options, calls.length);
			},
		},
	};
}

const ok = (body, headers = {}) => ({ statusCode: 200, body, headers });
const fail = (statusCode, code, message, headers = {}) => ({ statusCode, body: { error: { code, message } }, headers });

module.exports = { dist, fakeContext, ok, fail, waits };
