'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dist, fakeContext, ok, fail, waits } = require('./helpers');

const { describeError, retryDelayMs, flatverifyRequest, splitEmails, readResults } = dist('nodes/Flatverify/shared/transport.js');

test('401 says where to create a key', () => {
	const d = describeError(401, { error: { code: 'unauthorized', message: 'x' } });
	assert.match(d.message, /API key/);
	assert.match(d.description, /app\.flatverify\.com\/api-keys/);
});

test('402 points to billing and stays unlimited-first', () => {
	const d = describeError(402, { error: { code: 'payment_required', message: 'Your free checks are used up.' } });
	assert.equal(d.message, 'Your free checks are used up.');
	assert.match(d.description, /Every plan is unlimited/);
	assert.match(d.description, /app\.flatverify\.com\/billing/);
});

test('rate limit, open lists, busy and not found read differently', () => {
	assert.match(describeError(429, { error: { code: 'rate_limited', message: 'x' } }).message, /speed of your plan/);
	assert.equal(describeError(429, { error: { code: 'too_many_jobs', message: 'You already have 5 lists in progress.' } }).code, 'too_many_jobs');
	assert.match(describeError(503, { error: { code: 'busy', message: '' } }).message, /busy/);
	assert.match(describeError(404, { error: { code: 'not_found', message: 'No job with this id.' } }).message, /No job/);
	assert.match(describeError(413, { error: { code: 'too_many', message: '' } }).description, /200,000/);
	assert.match(describeError(500, 'oops').message, /oops/);
});

test('retry waits follow Retry-After, capped, then backoff', () => {
	assert.equal(retryDelayMs({ 'retry-after': '3' }, 0), 3000);
	assert.equal(retryDelayMs({ 'Retry-After': '999' }, 0), 60000);
	assert.equal(retryDelayMs({}, 0), 1000);
	assert.equal(retryDelayMs({}, 3), 8000);
});

test('a 429 is retried after Retry-After, then succeeds', async () => {
	waits.length = 0;
	const ctx = fakeContext({
		params: {},
		answer: (_, n) => (n === 1 ? fail(429, 'rate_limited', 'slow down', { 'retry-after': '2' }) : ok({ status: 'valid' })),
	});
	const body = await flatverifyRequest.call(ctx, 'POST', '/api/v1/verify', { body: { email: 'maya.chen@amazon.com' } });
	assert.equal(body.status, 'valid');
	assert.equal(ctx.calls.length, 2);
	assert.deepEqual(waits, [2000]);
	assert.equal(ctx.calls[0].credential, 'flatverifyApi');
	assert.equal(ctx.calls[0].url, 'https://app.flatverify.com/api/v1/verify');
});

test('503 busy is retried; too_many_jobs is not', async () => {
	let ctx = fakeContext({ params: {}, answer: (_, n) => (n < 3 ? fail(503, 'busy', 'busy', { 'retry-after': '1' }) : ok({ ok: 1 })) });
	assert.deepEqual(await flatverifyRequest.call(ctx, 'GET', '/api/v1/account'), { ok: 1 });
	assert.equal(ctx.calls.length, 3);
	ctx = fakeContext({ params: {}, answer: () => fail(429, 'too_many_jobs', 'You already have 5 lists in progress.') });
	await assert.rejects(flatverifyRequest.call(ctx, 'POST', '/api/v1/verify/bulk', { body: {} }), /5 lists in progress/);
	assert.equal(ctx.calls.length, 1);
});

test('retries stop after maxRetries', async () => {
	const ctx = fakeContext({ params: {}, answer: () => fail(503, 'busy', 'busy') });
	await assert.rejects(flatverifyRequest.call(ctx, 'GET', '/api/v1/account', { maxRetries: 2 }), /busy/);
	assert.equal(ctx.calls.length, 3);
});

test('splitEmails takes strings, separators and arrays', () => {
	assert.deepEqual(splitEmails('a@x.com, b@x.com;c@x.com\nd@x.com'), ['a@x.com', 'b@x.com', 'c@x.com', 'd@x.com']);
	assert.deepEqual(splitEmails(['a@x.com', ['b@x.com'], '', null]), ['a@x.com', 'b@x.com']);
	assert.deepEqual(splitEmails(undefined), []);
	assert.deepEqual(splitEmails('not an email'), []);
});

test('readResults follows next_after and stops at max', async () => {
	const pages = { '-': { results: [{ email: 'a' }, { email: 'b' }], next_after: 1 }, 1: { results: [{ email: 'c' }], next_after: null } };
	const ctx = fakeContext({ params: {}, answer: (o) => ok(pages[o.qs.after ?? '-']) });
	assert.deepEqual((await readResults.call(ctx, 'job1')).map((r) => r.email), ['a', 'b', 'c']);
	assert.equal(ctx.calls[0].qs.format, 'json');
	assert.equal(ctx.calls[1].qs.after, 1);
	const ctx2 = fakeContext({ params: {}, answer: (o) => ok(pages[o.qs.after ?? '-']) });
	assert.equal((await readResults.call(ctx2, 'job1', 1)).length, 1);
	assert.equal(ctx2.calls.length, 1);
});
