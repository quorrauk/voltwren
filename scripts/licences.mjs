// Gathers the licence texts of everything built into the app, for the LICENCES folder.
// Python packages keep theirs beside their own code in the kit.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const text = (dir) => readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice|ofl)/i.test(f) && !/\.(js|ts|json)$/.test(f)).sort().map((f) => { try { return readFileSync(join(dir, f), 'utf8').trim(); } catch { return ''; } }).filter(Boolean).join('\n\n');
const block = (name, version, licence, dir) => `${'='.repeat(78)}\n${name} ${version}\nLicence: ${licence ?? 'see below'}\n\n${text(dir) || '(The package has no separate licence file.)'}\n`;
const missing = [];

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages;
const npm = Object.entries(lock).filter(([p, x]) => p && !x.dev && existsSync(p)).map(([p, x]) => { if (!x.license) missing.push(p); return block(p.replace(/^.*node_modules\//, ''), x.version, x.license, p); });
writeFileSync('LICENCES/screens.txt', npm.join('\n'));

const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--manifest-path', 'src-tauri/Cargo.toml', '--filter-platform', 'x86_64-pc-windows-msvc'], { maxBuffer: 1e9 }));
const crates = meta.packages.filter((p) => p.source).sort((a, b) => a.name.localeCompare(b.name));
writeFileSync('LICENCES/core.txt', crates.map((p) => { if (!p.license && !p.license_file) missing.push(p.name); return block(p.name, p.version, p.license, dirname(p.manifest_path)); }).join('\n'));

const all = [...crates.map((p) => [p.name, p.license ?? '']), ...Object.entries(lock).filter(([p, x]) => p && !x.dev).map(([p, x]) => [p, x.license ?? ''])];
// Any choice of licence that leaves out the GPL family is fine to sell.
const share = all.filter(([, l]) => l && l.split(/ OR |\//).every((o) => /\bA?GPL/.test(o)));
console.log(`${npm.length} screen packages, ${crates.length} core packages. No licence stated: ${missing.join(', ') || 'none'}. Share-your-code licences: ${share.map(([n]) => n).join(', ') || 'none'}.`);
if (missing.length || share.length) process.exit(1);
