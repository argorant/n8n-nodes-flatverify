'use strict';
// Copy rules for every text a user or an AI agent reads: no long dashes, no verifier or data vendor names,
// no credit or quota talk, no per-day numbers, unlimited-first. Checks the node, the credential, README and templates.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { dist } = require('./helpers');

const { Flatverify } = dist('nodes/Flatverify/Flatverify.node.js');
const { FlatverifyApi } = dist('credentials/FlatverifyApi.credentials.js');

function strings(value, out = []) {
	if (typeof value === 'string') out.push(value);
	else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
	else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
	return out;
}

const root = path.join(__dirname, '..');
const templates = fs.readdirSync(path.join(root, 'templates')).filter((f) => f.endsWith('.json'));
const texts = {
	node: strings(new Flatverify().description).join('\n'),
	credential: strings(new FlatverifyApi().properties).join('\n'),
	readme: fs.readFileSync(path.join(root, 'README.md'), 'utf8'),
	changelog: fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'),
	...Object.fromEntries(templates.map((f) => [f, fs.readFileSync(path.join(root, 'templates', f), 'utf8')])),
};

const BANNED = [
	'mailtester', 'neverbounce', 'zerobounce', 'millionverifier', 'bouncer', 'kickbox', 'debounce', 'emailable',
	'verimails', 'capvant', 'granton', 'palmstone', 'pcap', 'reoon', 'myemailverifier', 'clearout',
	'overage', 'per day', 'a day', 'daily', 'per month', 'smtp', 'mx record', 'cache', 'quota',
];

test('at least four templates ship', () => {
	assert.ok(templates.length >= 4, templates.join(','));
});

for (const [name, text] of Object.entries(texts)) {
	test(`${name}: no long dashes`, () => {
		assert.ok(!/[\u2013\u2014]/.test(text), 'long dash found');
	});
	test(`${name}: no banned names or internals`, () => {
		const lower = text.toLowerCase();
		for (const word of BANNED) assert.ok(!new RegExp(`\\b${word}\\b`).test(lower), `"${word}" found`);
	});
	test(`${name}: credits only as "no credits"`, () => {
		const hits = text.toLowerCase().match(/[a-z]+ credits?\b/g) ?? [];
		for (const h of hits) assert.ok(/^no credits?$/.test(h), `"${h}"`);
	});
}

test('templates carry no keys, credential ids or pinned data', () => {
	for (const f of templates) {
		const wf = JSON.parse(texts[f]);
		assert.ok(!/fv_[A-Za-z0-9_-]{10,}/.test(texts[f]), `key-like value in ${f}`);
		assert.deepEqual(wf.pinData ?? {}, {}, `pinData in ${f}`);
		for (const n of wf.nodes) assert.ok(!n.credentials, `credentials on ${n.name} in ${f}`);
		assert.ok(wf.nodes.some((n) => n.name === 'Overview' && n.type === 'n8n-nodes-base.stickyNote'), `overview note in ${f}`);
		const working = wf.nodes.filter((n) => n.type !== 'n8n-nodes-base.stickyNote');
		assert.ok(working.length >= 5, `${f} has only ${working.length} working nodes`);
		assert.ok(working.some((n) => n.type.startsWith('n8n-nodes-flatverify.')), `${f} uses no Flatverify node`);
		for (const n of working) assert.ok(!/^(Code|If|Set|HTTP Request|Flatverify)\d*$/.test(n.name), `default node name ${n.name} in ${f}`);
	}
});

test('README says every plan is unlimited', () => {
	assert.match(texts.readme, /Every plan is unlimited/);
});
