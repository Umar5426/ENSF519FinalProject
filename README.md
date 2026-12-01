# ENSF 519 Outdoor Gear Storefront

Umar Khan
UCID: 30142631

**WATCH THE RECORDING HERE: https://www.youtube.com/watch?v=vcYTAIXLGC8&feature=youtu.be**

An outdoor equipment storefront built by Umar Khan for the ENSF 519 DevOps final project. The app supports customer data entry, validation, persistent records, and create/read/update/delete operations. It uses **Next.js + TypeScript** for the frontend and **Python + FastAPI** for all commerce logic.

Live storefront: https://ensf519-northline.umar5426.workers.dev

## Final project pipeline

Development is on the **Final** branch. Jenkinsfile implements the required sequence:

| Stage | Work and evidence |
| --- | --- |
| GitHub webhook / checkout | Push trigger, build cause, configured branch and commit SHA |
| Build application | Dependency installation, Python compilation, TypeScript checks and Next.js build |
| Selenium browser tests | Four Chrome journeys covering search, accounts, saved cart CRUD, checkout and order cancellation; JUnit results and screenshots |
| Docker image build and push | Web, API and gateway images tagged with commit SHA and build number |
| Terraform server deployment | AWS VPC, public subnet, network rules, SSH public key and Ubuntu EC2 instance |
| Ansible server configuration | SSH connection, Docker installation and a ready Minikube Kubernetes node |
| Run application containers | Three Docker containers, persistent database volume and storefront on port 8080 |
| Kubernetes orchestration | Deployments, services, persistent storage, scale web from two pods to three, delete a pod, verify replacement and restore two replicas |

Selenium source lives inside Jenkinsfile. Jenkins creates its temporary script and reports under the ignored .ci/ directory. A failing test stops publishing and deployment. The deployed API must report the source commit used to build the images. GitHub Actions also runs the embedded browser checks and validates the infrastructure source on pushes to Final; the required demonstration runs in Jenkins.

The AWS demonstration runs separately from the existing Cloudflare site. It uses one t3.medium application server with Minikube. Web and gateway each run two replicas; the SQLite API runs one replica with a persistent volume and a Recreate update strategy. Only the stateless tiers are scaled. Pod recovery works on the running node; this setup does not provide resilience to losing that node. Docker and Kubernetes use separate databases. Both retain records across container replacement, but destroying EC2 removes its local database volumes.

### Tutorial basis

The final demonstration combines the course exercises with this storefront:

| Course material | Work in this repository |
| --- | --- |
| Git classroom handout | Development on Final, review and merge to main, then a main-branch push |
| Selenium Python demo and Amazon example | Python WebDriver, Chrome, element locators, explicit waits and browser interactions |
| Jenkins installation notes | Ubuntu Jenkins service and jobs that execute the build and test commands |
| Docker installation, Dockerfile and assignment | Build an application image, log in, push to Docker Hub, pull and run with port mapping |
| aws.tf and Ubuntu commands | AWS provider, Ubuntu AMI, EC2 resource, variables, outputs, plan and apply |
| Ansible installation steps | Inventory, SSH authentication, ping and remote configuration |
| Kubernetes Minikube Installation | Minikube with the none driver on Linux, containerd, CNI tools, minikube status and kubectl |

The storefront is the application under test. Maven/JaCoCo apply to the tutorial's Java examples; this application uses Next.js and Python. The separate Docker assignment asks for an Ubuntu/Apache image created with docker commit and a screenshot PDF. Those are that assignment's deliverables. The final project's announcement specifically requires Docker image build and push in Jenkins.

Minikube 1.39.0 follows the supplied installation handout. Kubernetes and kubectl are pinned to 1.35.10, with crictl 1.35.0, to keep the demo compatible with the Ubuntu server's containerd installation. The tutorial's printed kubectl 1.31 client warning is avoided by installing a matching client. The S3 backend and Jenkins credential bindings support repeatable runs and credential handling; they are not additional demonstration stages.

### First Minikube rehearsal

The configuration playbook installs the Minikube prerequisites and runs minikube start --driver=none --container-runtime=containerd. Complete this initial setup before the timed presentation; downloads can take longer than an incremental run.

On a server used by the earlier K3s version, the playbook stops that cluster, releases its network rules and backs up its application storage to /opt/ensf519/k3s-data-before-minikube.tar.gz. It retains the K3s datastore and does not uninstall K3s. Minikube starts a separate cluster and a new application PVC; the old Kubernetes records are not automatically imported. The Docker database volume remains separate.

Rehearse the Final branch with DEPLOY=true. Check minikube status, a Ready node, the standard storage class, all deployments and both storefront health checks. An earlier successful K3s build is historical evidence; it does not verify this Minikube change. After a successful rehearsal, merge and record a fresh main-branch webhook run.

### Jenkins setup

Use a dedicated Ubuntu 24.04 x86_64 host or Linux agent. For Jenkins, application builds and Chrome together, start with 8 GiB RAM and 50 GiB disk. On a fresh host run:

    sudo bash deploy/jenkins/setup.sh

Finish the Jenkins setup wizard and create a private administrator account. Install Pipeline, Git, GitHub, Credentials Binding, SSH Credentials, JUnit, Timestamper and Pipeline Stage View. Use one executor for the dedicated demonstration agent; browser testing uses local ports 13000, 18000 and 4444.

Create a **Pipeline** job using **Pipeline script from SCM**, repository https://github.com/Umar5426/ENSF519FinalProject.git, branch specifier **origin/Final**, and script path **Jenkinsfile**. A first run with **DEPLOY=false** verifies build and Selenium; the five deployment stages skip.

Add these credentials through Jenkins, keeping values out of files and build parameters:

| Credential ID | Jenkins type | Values |
| --- | --- | --- |
| dockerhub | Username with password | Docker Hub username and push token |
| ensf519-ssh | SSH Username with private key | Username ubuntu and a dedicated RSA or Ed25519 private key without a passphrase |

The pipeline derives the SSH public key and gives only that public half to Terraform. SSH records the new host key for the run using StrictHostKeyChecking=accept-new.

Create public Docker Hub repositories **umar5426/ensf519-web**, **umar5426/ensf519-api** and **umar5426/ensf519-gateway**. Remote Docker and Kubernetes pull these public images without receiving the push token. A different namespace can be selected in the Jenkins environment settings.

Create a private S3 bucket in the chosen region, enable versioning and block public access. The pipeline keeps state at **ensf519/final/terraform.tfstate**, with encryption and S3 lock files. Reuse the same state across builds.

Terraform uses temporary AWS credentials from the IAM role attached to the Jenkins EC2 instance. In IAM, create a role for the EC2 service named **ENSF519-Jenkins**. For this course deployment, attach **AmazonEC2FullAccess** and add an inline policy for the selected state bucket. Replace STATE_BUCKET_NAME in both resource entries:

    {
      "Version": "2012-10-17",
      "Statement": [
        {
          "Effect": "Allow",
          "Action": "s3:ListBucket",
          "Resource": "arn:aws:s3:::STATE_BUCKET_NAME"
        },
        {
          "Effect": "Allow",
          "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
          "Resource": "arn:aws:s3:::STATE_BUCKET_NAME/ensf519/final/*"
        }
      ]
    }

Attach the role to ansible-master using **EC2 → Instances → Actions → Security → Modify IAM role**. The AWS provider and S3 backend obtain the role credentials automatically. The role needs no permission to create the state bucket because that bucket is prepared before the pipeline runs.

Save these non-secret settings in **Manage Jenkins → System → Global properties → Environment variables**. Webhook builds read the saved environment settings automatically.

| Jenkins environment variable | Value |
| --- | --- |
| DOCKERHUB_NAMESPACE | umar5426, or the intended Docker Hub account |
| AWS_REGION | Region for both the state bucket and application VM; default us-east-1 |
| TF_STATE_BUCKET | The existing private, versioned S3 bucket |
| JENKINS_CIDR | Jenkins public outbound IPv4 address followed by /32 |

Terraform permits SSH only from that /32 and opens storefront ports 8080 and 30080. Ansible runs kubectl through SSH, keeping the control-plane port private. EC2, storage and the public IPv4 address incur AWS charges while provisioned.

### Main-branch webhook and recording

Rehearse on Final. After review and merge into main, change the Jenkins branch specifier to **origin/main**. Add a GitHub repository webhook for **push** events with JSON payloads to **https://YOUR_JENKINS_HOST/github-webhook/**, including the final slash. This endpoint must be reachable from GitHub.

Set DEPLOY=true for a full rehearsal on Final. The main branch always runs all eight stages, including automatic webhook builds. Push a small real change to main and show **Started by GitHub push**, the matching SHA and all eight successful stages.

Jenkins archives JUnit results, screenshots, application logs and successful deployment metadata. Temporary browser data, scripts, registry credentials and plan files are cleaned afterward. Terraform state remains in S3. Keep the Jenkins host and application VM available for the viva; rehearse an incremental run after the initial downloads and installation.

After evaluation, initialize Terraform with the same state bucket, key and region and run terraform destroy from deploy/terraform. Supply the same TF_VAR_region, TF_VAR_jenkins_cidr and TF_VAR_ssh_public_key values, and review the destroy plan. The Jenkins host and state bucket need separate cleanup.

### Visible Chrome recording for Assignment 1

Assignment 1 asks for Python scripts, a PDF describing each test case and a recording where the browser opens and performs a test. Jenkins normally runs Chrome headlessly. To demonstrate the same tests visibly on your Mac, install Chrome, create a Python virtual environment, install selenium==4.38.0, and extract the embedded script into a temporary local file:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install selenium==4.38.0
python - <<'PY'
import tempfile
from pathlib import Path
source = Path("Jenkinsfile").read_text().split("cat > .ci/browser_checks.py <<'PY'\n", 1)[1].split("\nPY\n", 1)[0]
folder = Path(tempfile.gettempdir()) / "ensf519-browser-demo"
folder.mkdir(exist_ok=True)
(folder / "browser_checks.py").write_text(source)
print(folder / "browser_checks.py")
PY
BASE_URL=http://localhost:3000 HEADED=1 python "${TMPDIR:-/tmp}/ensf519-browser-demo/browser_checks.py"
```

Start the local application with npm run dev in a separate terminal first. Alternatively, set BASE_URL to the deployed Docker or Kubernetes storefront shown by Terraform. Leave SELENIUM_URL unset so webdriver.Chrome() opens local Chrome through Selenium Manager. The script runs all four cases; a recording may show any one case for Assignment 1. Its test report and screenshots go under .ci/reports in the current directory. Keep generated scripts, virtual environments and test data out of Git. The Assignment 1 PDF and visible-browser recording are separate from the final project's Jenkins recording and live demonstration.

## Run locally

Requires Node.js 22+ and Python 3.12+.

```sh
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
npm ci
npm run dev
```

Open http://localhost:3000. The development command starts Next.js and FastAPI together. Local SQLite is initialized automatically at `data/northline.sqlite3`, including 16 products and a `TRAIL10` discount code. No cloud account is needed locally.

Create an administrator using a private interactive prompt:

```sh
npm run db:admin
```

Sign in with that account and visit `/admin`. There are no hard-coded admin passwords, public role-escalation endpoints, or credentials in the repository.

## What the application does

| Area             | Working interactions                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catalog          | Database-driven products; category, keyword, sale, price, and sorting controls; pagination; stock availability; size selection                    |
| Accounts         | Validated registration and sign-in, password hashing, expiring HTTP-only cookie sessions, sign-out                                                |
| Bag              | Add items, change quantities, remove lines; guest bag merges into the signed-in database cart                                                     |
| Saved gear       | Save and remove favourite products, retained in the database                                                                                      |
| Checkout         | Address and postal-code validation, discount validation, shipping choice, server-calculated totals, persistent demo orders                        |
| Orders           | Owner-only order history, saved item prices and address, fulfilment timeline, cancellation with stock restoration                                 |
| Reviews          | Create, edit, and delete your review; aggregate product ratings; verified-order labels based on actual saved orders                               |
| Store management | Admin-only product creation/editing, stock and price changes, archiving/restoration, order fulfilment, revenue and inventory dashboard, audit log |

The payment step is deliberately simulated. It never requests card numbers, collects money, or ships physical goods. The flat 5% demo tax is illustrative. The product catalog and product stories are demonstration content.

## Architecture

The production site runs entirely on Cloudflare. Workers Static Assets serves the exported Next.js storefront. Requests under `/api/*` run the Python FastAPI application through the Workers ASGI adapter, with a native `DB` binding to D1. The frontend and API share one HTTPS origin. Database API tokens are unnecessary in the deployed Worker.

Local development runs Next.js and FastAPI separately, with Next.js forwarding API requests to port 8000. Local records use SQLite.

Prices use integer cents. Checkout stores an immutable item and address snapshot. One SQL insertion runs validation and inventory/coupon/order-item triggers in the same transaction. A failed stock check rolls back the whole order. Idempotency keys prevent duplicate checkout requests from creating duplicate orders. Cancellation restores inventory once, and the fulfilment state machine prevents reopening cancelled orders.

## Deploy to Cloudflare

Requires Node.js 22+, Python 3.12+, and [uv](https://docs.astral.sh/uv/). `wrangler.jsonc` selects the `ensf519-northline` Worker and its existing D1 database.

```sh
npm ci
npm run build:cloudflare
uv run --group dev pywrangler deploy --dry-run
npm run deploy:cloudflare
```

Authenticate Wrangler to the intended Cloudflare account before deploying. `npm run build:cloudflare` creates the static storefront in `out/` and copies only runtime Python modules into `.cloudflare/source/`. Pywrangler installs the Python dependencies for the Workers runtime and packages the API. Build output, credentials, and local databases are ignored by Git.

For a fresh account, create a D1 database, update its identifiers in `wrangler.jsonc`, apply `backend/schema.sql`, and seed the catalog using the database management command with private D1 API credentials. Existing records must be preserved on subsequent deployments. The production database was initialized with all 16 products and `TRAIL10` before deployment.

The primary paths are `/`, `/shop`, `/products?slug=ridgeline-35`, `/account`, `/checkout`, `/orders?id=ORDER_ID`, and `/admin`. Product and order identifiers use query parameters so the storefront can be statically exported. `/api/health` checks D1; `/api/docs` exposes the API reference.

## Administrator access

A private, expiring invitation allows the selected store owner to set their own password at `/setup`. The invitation token is passed in the URL fragment, removed from browser history on load, and sent only in the setup request body. Only its SHA-256 digest is stored in D1. Account creation atomically consumes the invitation; invalid, expired, reused, or wrong-email invitations cannot create an administrator. Normal registration always creates customer accounts and cannot claim an email reserved by an active invitation.

For local development, `npm run db:admin` remains available. No default administrator password is committed. Passwords use salted PBKDF2-SHA256; Workers uses the platform-supported 100,000 iterations, while local Python uses 600,000. Sessions use random HTTP-only, SameSite cookies and HTTPS Secure cookies in production.

## CI/CD and containers

Pushes to main and Final, plus pull requests into main, run API startup checks, TypeScript checks, the Cloudflare production build, Selenium browser checks, and infrastructure validation in GitHub Actions. These checks do not require cloud secrets.

The Cloudflare deployment job runs after verification when repository variable `CLOUDFLARE_DEPLOY_ENABLED=true` and secret `CLOUDFLARE_API_TOKEN` are configured. The token must allow Workers deployment and D1 access for the selected account. The job deploys the verified source and checks the public API health endpoint. The initial deployment was performed through the authenticated Cloudflare connection; enabling automatic CI deployment requires configuring that repository secret.

For a container demonstration:

```sh
docker compose up --build -d
docker compose exec api python -m backend.manage admin
```

Open http://localhost:8080. Nginx routes web and API requests to separate containers. SQLite lives on a named Docker volume, so records survive container replacement. Stop with `docker compose down`; do not add `-v` unless you intend to remove the database volume.

## Verification and telemetry

```sh
npm run typecheck
npm run build:cloudflare
```

The inline Selenium journeys cover product search, rejected sign-in, successful account creation/sign-in, saved cart CRUD, postal-code and coupon validation, checkout, order persistence and cancellation. The workflow also checks API startup and a seeded catalog. Separate test files are not stored in the repository.

`/api/health` checks the database and reports the service version and deployed commit. Responses include `X-Request-ID` and `Server-Timing`. Structured request logs contain the route, HTTP status, duration, and request ID, without request bodies, passwords, or cookies. The admin activity log records management changes.

See [the demonstration guide](docs/demonstration.md) for the final project recording sequence and viva preparation.

## Assets

Product illustrations are original SVGs generated by `scripts/catalog-art.py`. The landscape image is supplied by [Unsplash](https://images.unsplash.com/photo-1464822759023-fed622ff2c3b). Fonts are DM Sans and Manrope, available under the SIL Open Font License.

