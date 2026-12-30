/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

// Checks that the Playwright files this repo shares with openMF/web-app
// still have the same content there.
//
// The list of files and the web-app ref to compare with are in
// playwright/shared-with-web-app.json. The two repos format code
// differently, so both sides are formatted with this repo's Prettier
// settings before they are compared.
//
//   node scripts/check-e2e-shared-files.mjs                  compare with GitHub
//   node scripts/check-e2e-shared-files.mjs --web-app <dir>  compare with a checkout
//   node scripts/check-e2e-shared-files.mjs --ref <ref>      another branch, tag or commit
//
// A change to a shared file needs a pull request in each repo, and one of
// them is merged first. Until then the file differs from the web-app ref.
// List the web-app pull request under "pendingPullRequests" in the JSON
// file: a file that differs from the ref passes when it matches the head
// of one of them. Take the number out again once it is merged.
//
// Exit code 1 means at least one file differs or is missing.

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import prettier from 'prettier'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifestPath = path.join(root, 'playwright', 'shared-with-web-app.json')

function option(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

async function format(source, file) {
  const options = await prettier.resolveConfig(path.join(root, file))
  return prettier.format(source, { ...options, filepath: file })
}

async function readFromCheckout(dir, file) {
  return readFile(path.join(dir, file), 'utf8')
}

async function readFromGitHub(repository, ref, file) {
  const url = `https://raw.githubusercontent.com/${repository}/${ref}/${file}`
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText} for ${url}`)
  }
  return response.text()
}

function firstDifference(ours, theirs) {
  const a = ours.split('\n')
  const b = theirs.split('\n')
  const length = Math.max(a.length, b.length)
  for (let line = 0; line < length; line++) {
    if (a[line] !== b[line]) {
      return [
        `    line ${line + 1}`,
        `    here:    ${a[line] ?? '(end of file)'}`,
        `    web-app: ${b[line] ?? '(end of file)'}`,
      ].join('\n')
    }
  }
  return ''
}

const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
const checkout = option('--web-app')
const ref = option('--ref') ?? manifest.ref
const source = checkout
  ? `the checkout at ${checkout}`
  : `${manifest.repository}@${ref}`

// A checkout already holds whatever state is wanted, so pending pull
// requests only count when comparing with GitHub.
const pending = checkout ? [] : (manifest.pendingPullRequests ?? [])

/** The pending web-app pull request whose head has this content, if any. */
async function matchingPendingPullRequest(file, oursFormatted) {
  for (const number of pending) {
    try {
      const theirs = await readFromGitHub(
        manifest.repository,
        `refs/pull/${number}/head`,
        file
      )
      if ((await format(theirs, file)) === oursFormatted) {
        return number
      }
    } catch {
      // Not readable in that pull request: try the next one.
    }
  }
  return undefined
}

const problems = []
const waiting = []
for (const file of manifest.files) {
  try {
    const oursFormatted = await format(
      await readFile(path.join(root, file), 'utf8'),
      file
    )

    // A file that is new in a pending pull request is not at the ref yet.
    let theirsFormatted
    let readError
    try {
      const theirs = checkout
        ? await readFromCheckout(checkout, file)
        : await readFromGitHub(manifest.repository, ref, file)
      theirsFormatted = await format(theirs, file)
    } catch (error) {
      readError = error
    }

    if (oursFormatted === theirsFormatted) {
      continue
    }
    const number = await matchingPendingPullRequest(file, oursFormatted)
    if (number !== undefined) {
      waiting.push(`  ${file} (pull request #${number})`)
    } else if (readError) {
      throw readError
    } else {
      problems.push(
        `  ${file} differs\n${firstDifference(oursFormatted, theirsFormatted)}`
      )
    }
  } catch (error) {
    problems.push(
      `  ${file}: ${error instanceof Error ? error.message : error}`
    )
  }
}

if (problems.length > 0) {
  console.error(
    `${problems.length} of ${manifest.files.length} shared files do not match ${source}:\n`
  )
  console.error(problems.join('\n'))
  console.error(
    '\nA shared file is changed in both repos. If the change belongs to one ' +
      'app only, it goes into playwright/config or playwright/pages instead.'
  )
  process.exit(1)
}

if (waiting.length > 0) {
  console.log(
    `${manifest.files.length - waiting.length} of ${manifest.files.length} shared files match ${source}. ` +
      `${waiting.length} match a pull request in ${manifest.repository} that is not merged yet:\n`
  )
  console.log(waiting.join('\n'))
} else {
  console.log(`${manifest.files.length} shared files match ${source}.`)
  if (pending.length > 0) {
    console.log(
      `"pendingPullRequests" (${pending.join(', ')}) is no longer needed and can be emptied.`
    )
  }
}
