# Putting the game online

The game has two parts. The room server runs on Google Cloud Run in Mumbai, the page on Cloudflare Pages.

## 1. The server

The game has a Google account and a Google Cloud project of its own. `PROJECT_ID` is on the front page of the console. The tool on Soham's computer is normally signed in to another account, for bhatak-go, which has nothing to do with the game. So the game has its own settings in it, called `mh12`, and every command names them.

Once, and sign in with the account of the game:

```
gcloud config configurations create mh12 --no-activate
gcloud auth login --configuration=mh12
gcloud config set project PROJECT_ID --configuration=mh12
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --configuration=mh12
```

After that, `.github/workflows/deploy.yml` does it, and only when somebody asks for it:

1. On GitHub, open Actions and choose "Deploy".
2. Click "Run workflow", choose the branch and what to put online (the page, the server, or both), and click the green button.

It runs the full check first, and puts that branch online if everything passes. There is only one server, so it takes the place of the one before, whatever branch that came from.

### Versions

The version is the number in `package.json`, such as 0.1.0. Raise it before deploying a new server, then push. The page alone needs no new number.

- `npm version patch --no-git-tag-version` for a repair: 0.1.0 becomes 0.1.1
- `npm version minor --no-git-tag-version` for something new: 0.1.0 becomes 0.2.0

The action refuses a number that already stands for other code. Once the server is online, it adds the version with a list of its changes under Releases on GitHub.

To go back, run the workflow again and choose the tag of an old version, such as `v0.1.0`, instead of a branch.

GitHub signs in at Google as `github-deployer`, without a stored key. Google only accepts this repository, and only a workflow that Soham started by hand. A rule on GitHub lets only the owner change `master`. The account can do no more than store a new version and start it. The server itself runs as `mh12-server`, which has no rights at all.

To deploy from this computer instead:

```
gcloud run deploy mh12-server --configuration=mh12 --source . --region asia-south1 --min-instances 0 --max-instances 1 --concurrency 200 --timeout 3600 --cpu 1 --memory 512Mi --service-account mh12-server@PROJECT_ID.iam.gserviceaccount.com
```

The address of the server is `https://mh12-server-....run.app`.

- **`--max-instances 1` must stay.** The rooms live in the memory of the server. With two servers, friends would not find each other's room. It also limits the cost.
- `--timeout 3600`: Cloud Run ends every connection after an hour at the latest. The game then connects again by itself.
- A new version ends the matches that are being played, so do not deploy during one.

## 2. The page

The same action builds the page and sends it to Cloudflare Pages, to the project `mh12`. The first time, it makes that project itself. A push alone changes nothing online.

It needs three secrets, on GitHub under Settings, Secrets and variables, Actions:

| Secret | Value |
| --- | --- |
| `VITE_SERVER_URL` | the address of the server, without a slash at the end |
| `CLOUDFLARE_ACCOUNT_ID` | the ID of the Cloudflare account that manages bhatakgo.com |
| `CLOUDFLARE_API_TOKEN` | a token with one permission: Account, Cloudflare Pages, Edit |

To go back, open the project in Cloudflare, choose an older entry under Deployments, and click "Rollback".

After a change in `shared/`, deploy "server and page", or the two follow different rules.

## 3. The domain

Once, after the first page is online: in the Pages project, under Custom domains, add `mh12.bhatakgo.com`. The DNS of bhatakgo.com is in the same Cloudflare account, so Cloudflare adds the record `mh12` itself. Leave all other records alone, because `www` belongs to another project.

## 4. Visitors

Google Analytics counts visits, rooms opened, and matches started and finished (property MH12, `client/analytics/`). It works only on `mh12.bhatakgo.com`, and only for players who click "Allow" on the home screen. Names and room codes are never sent. Keep "Enhanced measurement" off in Google Analytics, because it could send the room code.

## Good to know

- All horns are free to use, says Soham (29 December 2026), and so are the first four voices in `public/sounds/voices/` (30 December 2026).
- `passenger-man.mp3` and `passenger-woman.mp3` were made on the free plan of ElevenLabs (31 December 2026). Check whether its terms allow that on the public page, and whether ElevenLabs has to be named.
- When the trial of Google Cloud ends, the server stops. Nothing is stored on it, so it can move anywhere that runs a Dockerfile.
