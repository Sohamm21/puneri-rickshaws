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

After that, `.github/workflows/deploy-server.yml` does it, and only when somebody asks for it:

1. On GitHub, open Actions and choose "Deploy server".
2. Click "Run workflow", choose the branch, and click the green button.

It runs the full check first, and puts the server of that branch online if everything passes. There is only one server, so it takes the place of the one before, whatever branch that came from.

### Versions

The version is the number in `package.json`, such as 0.1.0. Raise it before deploying something new, then push:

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

In Cloudflare: Workers & Pages, create a Pages project, and connect the GitHub repository.

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Output folder | `dist` |
| Variable `NODE_VERSION` | `22` |
| Variable `VITE_SERVER_URL` | the address of the server, without a slash at the end |

Every push to `master` then updates the page. After changing a variable, start a new build.

After a change in `shared/`, deploy the server too, or the page and the server follow different rules.

## 3. The domain

In the Pages project, under Custom domains, add `mh12.bhatakgo.com`. Only after that, add a record where the DNS of bhatakgo.com is managed: type `CNAME`, name `mh12`, target the `....pages.dev` address. Leave all other records alone, because `www` belongs to another project.

## Good to know

- The recorded horns and voices are not in git, because their licences are unknown, so they are silent online.
- When the trial of Google Cloud ends, the server stops. Nothing is stored on it, so it can move anywhere that runs a Dockerfile.
