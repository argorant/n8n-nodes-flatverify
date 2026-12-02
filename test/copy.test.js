'use strict';
// Copy rules for every text a user or an AI agent reads: no long dashes, no verifier or data vendor names,
// no credit or quota talk, no per-day numbers, unlimited-first. Checks the node, the credential, README and templates.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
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
	'neverbounce', 'zerobounce', 'millionverifier', 'bouncer', 'kickbox', 'debounce', 'emailable', 'reoon',
	'myemailverifier', 'clearout', 'overage', 'per day', 'a day', 'daily', 'per month', 'smtp', 'mx record', 'cache',
	'quota',
];
// Company, brand and supplier names this package must never print. Kept as SHA-256 so this public file
// does not spell them out; every one- and two-word phrase of a text is hashed and looked up.
const HIDDEN = new Set([
	'b96b3af05b38f00b4f65880f6dba987867134ce791de04975067cbc9742f9004',
	'a422b05a81b9fa6b52eba7d7f67f8f0afde60c191f9f30636692172feb615c28',
	'f14f00693d360a564b50da14b758839fc3d7ae6653ece71ed52bd1929473a322',
	'ff17a044de83de5529afb13af695eedbfcf12f552b55c9f4338467b5fa0360f1',
	'676f7735542ca282c6107a3964f71cab5cb17ab499291eba11ad002d1ba1e804',
	'2db66b5a13e8f96512bf41047a1a1540830da1b081cf13e351a6a2cf1f2ba790',
	'868bf831c705eb3f9dc27ee73c793781dd57c254c76cb97059946f083cc976ae',
	'ff3ed7cbf694b9da51b7617e827def2dfaf824596500228573f4cd5857793b33',
	'7b7a5d83f6960f04d0922a34bd16ea727babb62029c00a63859e8b51b8e89a21',
	'2f934b37bf18abd13ee7fb522b20675d16c8ddeb27d3723f51c5b5573cee566b',
]);
function hiddenHits(lower) {
	const words = lower.split(/[^a-z0-9]+/).filter(Boolean);
	const hits = [];
	for (let n = 1; n <= 2; n++) {
		for (let i = 0; i + n <= words.length; i++) {
			const phrase = words.slice(i, i + n).join(' ');
			if (HIDDEN.has(createHash('sha256').update(phrase).digest('hex'))) hits.push(phrase);
		}
	}
	return hits;
}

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
		assert.deepEqual(hiddenHits(lower), [], 'hidden name found');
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
