import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Peeve } from '../nodes/Peeve/Peeve.node';

// Plain JavaScript on purpose: n8n-node lint checks .ts files for n8n Cloud rules, and this
// test needs the file system to check the package itself.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

function files(dir, ext) {
	return readdirSync(dir).flatMap((name) => {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) return files(p, ext);
		return ext.test(name) ? [p] : [];
	});
}

const runtimeSources = [
	...files(join(root, 'nodes'), /\.ts$/),
	...files(join(root, 'credentials'), /\.ts$/),
];

describe('package rules for verified community nodes', () => {
	it('has no runtime dependencies and only n8n-workflow as a peer', () => {
		expect(pkg.dependencies === undefined || Object.keys(pkg.dependencies).length === 0).toBe(true);
		expect(pkg.peerDependencies).toEqual({ 'n8n-workflow': '*' });
	});

	it('lists exactly the built node and credential', () => {
		expect(pkg.name).toBe('@peeve/n8n-nodes-peeve');
		expect(pkg.keywords).toContain('n8n-community-node-package');
		expect(pkg.n8n.nodes).toEqual(['dist/nodes/Peeve/Peeve.node.js']);
		expect(pkg.n8n.credentials).toEqual(['dist/credentials/PeeveApi.credentials.js']);
	});

	it.each(runtimeSources.map((f) => [f.replace(root, '')]))(
		'%s does not touch env, files, processes or eval',
		(rel) => {
			const src = readFileSync(join(root, rel), 'utf8');
			expect(src).not.toMatch(/process\.env/);
			expect(src).not.toMatch(/\bfrom ['"](node:)?fs['"]|require\(['"](node:)?fs['"]\)/);
			expect(src).not.toMatch(/child_process/);
			expect(src).not.toMatch(/\beval\(|new Function\(/);
		},
	);

	it('is read only: every request is a GET', () => {
		const transport = readFileSync(join(root, 'nodes/Peeve/shared/transport.ts'), 'utf8');
		expect(transport).toMatch(/method: 'GET'/);
		expect(transport).not.toMatch(/method: '(POST|PATCH|PUT|DELETE)'/);
	});

	it('sets usableAsTool and main input and output', () => {
		const d = new Peeve().description;
		expect(d.usableAsTool).toBe(true);
		expect(d.inputs).toEqual(['main']);
		expect(d.outputs).toEqual(['main']);
	});
});

describe('copy rules', () => {
	const copyFiles = [...runtimeSources, join(root, 'README.md'), join(root, 'package.json')];
	it.each(copyFiles.map((f) => [f.replace(root, '')]))(
		'%s has no em dashes or mobylogix',
		(rel) => {
			const text = readFileSync(join(root, rel), 'utf8');
			expect(text).not.toMatch(/—/);
			expect(text).not.toMatch(/mobylogix/i);
		},
	);
});
