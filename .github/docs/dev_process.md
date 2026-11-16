# Development and release process

## Table of contents

- [Branch rules](#branch-rules)
- [1. Create a feature branch](#1-create-a-feature-branch)
- [2. Implement, test, commit, and push](#2-implement-test-commit-and-push)
- [3. Merge the feature into dev](#3-merge-the-feature-into-dev)
  - [Recommended: feature PR](#recommended-feature-pr)
  - [Alternative: merge locally and push dev](#alternative-merge-locally-and-push-dev)
- [4. Validate dev](#4-validate-dev)
- [5. Open the release PR: dev into main](#5-open-the-release-pr-dev-into-main)
- [6. Synchronize both branches after the release merge](#6-synchronize-both-branches-after-the-release-merge)
- [7. Tag the released main commit](#7-tag-the-released-main-commit)
- [8. Deploy on the production host](#8-deploy-on-the-production-host)
- [Resolving release PR conflicts](#resolving-release-pr-conflicts)
- [Hotfixes](#hotfixes)
- [Quick reminder](#quick-reminder)

## Branch rules

- `main`: released code. Do not normally develop directly on this branch.
- `dev`: integration branch where features are validated before release.
- `feature/<name>`: a temporary branch created from `dev` for one change.
- Feature PRs into `dev` may use **Squash and merge**; delete the feature branch afterward.
- Release PRs from `dev` into `main` must use **Create a merge commit**, never squash or rebase.
- After every release merge, merge `main` back into `dev` before starting more work.

Squashing or rebasing `dev` into `main` creates different commit IDs. Reusing `dev` afterward can make later PRs list old commits again, even when their code is already on `main`.

Commands below work in PowerShell. Replace example branch names, commit messages, and version numbers. Start with a clean working tree (`git status`); commit or stash unfinished work before switching branches or merging.

## 1. Create a feature branch

Update `dev`, then branch from it:

```powershell
git switch dev
git pull --ff-only origin dev
git switch -c feature/my-feature
```

## 2. Implement, test, commit, and push

Make the change and run the relevant checks:

| App | Checks |
| --- | --- |
| FastAPI | `task b:test`, `task b:lint`; `task b:coverage` for service logic |
| Vue | `task f:test`; `task f:e2e` for end-to-end changes |
| Exercise catalog API | `task c:test` |
| Exercise catalog UI | `task e:test` |

Container-based checks require the development stack to be running (`task up`).

Review the diff and stage only intended files. Never stage secrets or local environment files.

```powershell
git status
git diff
git add -- path\to\changed-file
git diff --staged
git commit -m "Describe the change"
git push -u origin feature/my-feature
```

Repeat the edit/test/commit/push cycle as needed.

## 3. Merge the feature into dev

### Recommended: feature PR

On GitHub:

1. Open a PR with **base `dev`** and **compare `feature/my-feature`**.
2. Review the files changed and wait for required checks to pass.
3. Use **Squash and merge** (or a merge commit).
4. Delete the remote feature branch after merging.

Update local `dev`:

```powershell
git switch dev
git pull --ff-only origin dev
```

There is no extra push needed here: GitHub already updated remote `dev`. A squash-merged local feature branch may not be considered merged by Git; do not reuse it for the next feature.

### Alternative: merge locally and push dev

If merging the feature locally instead of using a feature PR:

```powershell
git switch dev
git pull --ff-only origin dev
git merge --no-ff feature/my-feature
```

Review the merge and rerun relevant checks, then push:

```powershell
git push origin dev
git branch -d feature/my-feature
```

Use one of these two approaches, not both.

## 4. Validate dev

Wait for validation triggered by the push to `dev` to pass. Run relevant app checks locally too; the existing CI workflow does not necessarily cover every app.

If validation fails, fix the issue and push the correction before releasing.

## 5. Open the release PR: dev into main

On GitHub:

1. Open a PR with **base `main`** and **compare `dev`**.
2. Review **Files changed** and the available checks.
3. Resolve conflicts locally if necessary (see below).
4. Select **Create a merge commit**.
5. Keep `dev`; it is a permanent branch.

Do not use **Squash and merge** or **Rebase and merge** for this PR.

## 6. Synchronize both branches after the release merge

After GitHub merges the release PR:

```powershell
git fetch origin
git switch main
git pull --ff-only origin main
git switch dev
git pull --ff-only origin dev
git merge origin/main
git push origin dev
```

This brings the release merge commit back into `dev`, preserving shared history for the next PR.

If `pull --ff-only` fails, stop and inspect the branch divergence; do not force-push or reset blindly.

## 7. Tag the released main commit

Switch to updated `main` and choose the next unused semantic-version tag:

```powershell
git switch main
git pull --ff-only origin main
git tag --list 'v*'
git log -1 --oneline
git tag -a v1.2.3 -m "Release v1.2.3"
git push origin v1.2.3
```

Replace `v1.2.3` with the actual next version. Tag `main`, not an unreleased feature or `dev` commit. Do not move or overwrite a published release tag.

Pushing a matching `v<major>.<minor>.<patch>` tag triggers [release.yml](../workflows/release.yml). It runs `task build:all-multi`, publishing AMD64 and ARM64 images to GHCR for:

- FastAPI
- Vue frontend
- Nginx reverse proxy
- Exercise catalog API
- Exercise catalog UI

Each image receives a versioned tag and a `-latest` tag. The workflow also creates a GitHub Release.

Wait for the release workflow to succeed before deploying.

## 8. Deploy on the production host

Update the production checkout to the released version so the Compose configuration matches the images:

```powershell
git fetch origin --tags
git switch --detach v1.2.3
```

Keep the host's local production environment files and certificates in place. If the GHCR package is private, authenticate first with `docker login ghcr.io`.

```powershell
task prod:deploy
task prod:ps
```

Check the application and catalog URLs, and inspect logs if needed:

```powershell
task prod:logs -- exercise-catalog-api
```

Production Compose uses `-latest` image tags by default when configured that way. For a pinned deployment or rollback, set all five `*_DOCKER_IMAGE_TAG` variables in the host's `.env.prod` to the corresponding versioned tags (for example, `fastapi-v1.2.3` and `exercise-catalog-api-v1.2.3`) before deploying.

## Resolving release PR conflicts

Resolve conflicts by merging `main` into `dev` locally, then push `dev` to update the existing PR:

```powershell
git fetch origin
git switch dev
git pull --ff-only origin dev
git merge origin/main
git status
```

For each conflicting file:

1. Review both versions.
2. Edit the file to keep the intended result and remove conflict markers.
3. Stage the resolution with `git add -- path\to\file`.
4. If the intended result is deletion, use `git rm -- path\to\file`.

Do not automatically choose `dev` for everything: a conflict may include a needed fix from `main`. Also review non-conflicting staged changes; merging can bring back files previously deleted on `dev`.

Once no unmerged paths remain, rerun checks and finish the merge:

```powershell
git diff --staged
git commit -m "Merge main into dev"
git push origin dev
```

Then return to the PR, wait for checks, and use **Create a merge commit**.

To abandon an in-progress merge before committing, use `git merge --abort`.

## Hotfixes

If an urgent fix goes directly into `main`, merge `origin/main` into `dev` and push `dev` immediately afterward. Otherwise, the branches will drift apart again.

## Quick reminder

```text
dev -> feature branch -> implement/test/commit/push
    -> feature PR into dev (squash allowed; delete feature branch)
    -> validate dev
    -> PR dev into main (MERGE COMMIT ONLY)
    -> sync main back into dev
    -> tag updated main and push the tag
    -> wait for image builds -> deploy
```