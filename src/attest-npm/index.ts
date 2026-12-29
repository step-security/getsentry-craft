import { writeFile } from 'fs/promises';

import { attestProvenance } from '@actions/attest';
import * as core from '@actions/core';
import { glob } from 'glob';

import { npmSubject } from './subject';

async function validateSubscription(): Promise<void> {
  const upstream = 'getsentry/craft';
  const actionRepo = process.env.GITHUB_ACTION_REPOSITORY ?? '';
  const docsUrl =
    'https://docs.stepsecurity.io/actions/stepsecurity-maintained-actions';
  const repoPrivate = process.env.REPO_PRIVATE === 'true';

  process.stdout.write(
    `\n\x1b[1;36mStepSecurity Maintained Action\x1b[0m\nSecure drop-in replacement for ${upstream}\n`,
  );
  if (!repoPrivate) {
    process.stdout.write('\x1b[32m✓ Free for public repositories\x1b[0m\n');
  }
  process.stdout.write(`\x1b[36mLearn more:\x1b[0m ${docsUrl}\n\n`);

  if (repoPrivate) {
    const serverUrl =
      process.env.GITHUB_SERVER_URL ?? 'https://github.com';
    const repo = process.env.GITHUB_REPOSITORY ?? '';
    const body =
      serverUrl !== 'https://github.com'
        ? JSON.stringify({ action: actionRepo, ghes_server: serverUrl })
        : JSON.stringify({ action: actionRepo });
    const apiUrl = `https://agent.api.stepsecurity.io/v1/github/${repo}/actions/maintained-actions-subscription`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (response.status === 403) {
        core.setFailed(
          `This action requires a StepSecurity subscription for private repositories. Learn more: ${docsUrl}`,
        );
        process.exit(1);
      }
    } catch {
      console.log('Timeout or API not reachable. Continuing to next step.');
    }
  }
}

/**
 * Entry point of the `attest-npm` action: signs each matching npm tarball
 * and writes its Sigstore bundle to `<tarball>.sigstore`, which Craft's npm
 * target passes to `npm publish --provenance-file`.
 */
async function main(): Promise<void> {
  await validateSubscription();
  const patterns = core.getMultilineInput('tarballs', { required: true });
  const token = core.getInput('github-token', { required: true });
  const tarballs = (await glob(patterns, { nodir: true })).sort();
  if (tarballs.length === 0) {
    throw new Error(`No tarballs match ${patterns.join(', ')}`);
  }

  // npm accepts a bundle only when it has exactly one subject, so each
  // tarball gets its own attestation.
  for (const tarball of tarballs) {
    const subject = await npmSubject(tarball);
    const { bundle } = await attestProvenance({ subjects: [subject], token });
    await writeFile(`${tarball}.sigstore`, JSON.stringify(bundle));
    core.info(`Attested ${subject.name}: ${tarball}.sigstore`);
  }
}

main().catch(error => core.setFailed(error));
