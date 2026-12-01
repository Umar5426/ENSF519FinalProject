# Final project recording and viva

Submit the Jenkins pipeline recording on D2L by **November 30, 2026**. No late submission or grace period is permitted. The newer presentation schedule gives seven minutes for the live demonstration and seven minutes for viva. Group 17 presents December 1, 2026, 11:05–11:19 a.m.; be ready by 10:55 a.m.

## Tutorial commands to explain

Connect the final pipeline to the supplied exercises: Python webdriver.Chrome/find_element/WebDriverWait, docker build/login/push/run/ps, terraform init/plan/apply/output, Ansible inventory/SSH/ping/playbooks, and minikube start --driver=none/status with kubectl get/apply/scale.

The final Docker build uses the storefront's Dockerfiles. The separate Docker assignment's docker commit and Apache welcome-page exercise does not replace this application. Its PDF submission and Assignment 1's test-case PDF/browser recording should not be presented as extra final-project stages.

Complete the initial Minikube installation before recording or presenting the incremental pipeline. Use a successful Minikube run as rehearsal evidence, and capture a fresh main-branch webhook run for the submission.

## Before recording

- Complete an initial deployment and rehearse an incremental run. Confirm credentials, the state bucket, public Docker Hub repositories and Jenkins outbound IP.
- Configure the release job for main and save the environment settings described in README.md. Main runs all eight stages automatically.
- Keep Jenkins, the GitHub webhook delivery page, Docker Hub, the EC2 instance and both deployed storefront URLs available.
- Use sample customer details and keep credential screens out of the recording.

Start recording before committing to main or merging a pull request. Show the new commit in GitHub, then switch to Jenkins and show the GitHub push build cause and matching checkout commit. Let the webhook start the recorded run automatically.

## Recording sequence

| Show | What to explain |
| --- | --- |
| Commit and push a small change to main | Show the SHA and successful push webhook delivery. |
| Jenkins starts automatically | Show the GitHub push build cause and matching checkout SHA. |
| Build application | Next.js builds and the TypeScript/Python checks pass. |
| Selenium tests | Open the four results and screenshots. Chrome uses the built storefront and a disposable database. Test failures stop publishing and deployment. |
| Docker build and push | Show web, API and gateway images in Docker Hub, tagged with the commit and build number. |
| Terraform deployment | Show apply output and the EC2 instance. An incremental run may correctly report no infrastructure changes. |
| Ansible configuration | Show the inventory/SSH connection, Ansible ping, successful recap, minikube status and a Ready node. |
| Container execution | Show running Docker containers, port 8080 and /api/health reporting the commit. |
| Kubernetes orchestration | Show web scaling from two pods to three, a deleted pod, its new replacement, the return to two replicas, services and the database PVC. |
| Deployed application | Open port 30080 and /api/health, add an item to the bag, then finish on the successful Jenkins run. |

Record the actual execution. Fix failed stages and record a successful run. Verify playback before uploading to D2L; a repository video link does not replace the mandatory D2L submission.

## Live presentation

The instructor confirmed a live demonstration followed by viva, with no slides required. Explain the architecture while the incremental pipeline runs. Show the trigger and progressing stages, the deployed storefront and pod replacement. Leave time for questions within seven minutes, followed by seven minutes of viva. Keep the submitted recording available as supporting evidence if a live download is slow.

## Viva preparation

| Question | Key point |
| --- | --- |
| Why Jenkins when the site uses Cloudflare? | The final requires Jenkins and server/container automation; AWS demonstrates the same app through that toolchain. |
| Why Terraform and Ansible? | Terraform manages infrastructure and state. Ansible connects to configure software and deployments. |
| Why remote state and locking? | Later builds must find the same infrastructure. S3 survives workspace cleanup, versioning supports recovery and locking prevents concurrent state writes. |
| What stops a broken release? | Build/Selenium failures stop later stages. Deployment health checks also verify the source commit. |
| What does Selenium test? | Search, account validation/sign-in, persisted cart CRUD, checkout validation, saved orders and cancellation through a browser. |
| What does Kubernetes add? | Replica counts, service routing, readiness checks, rolling web updates and replacement of deleted web pods. |
| Why one API pod? | This version uses local SQLite, with one API replica and persistent storage. Stateless tiers can scale. |
| Does this survive EC2 failing? | It recovers pods on the running node. It does not provide multiple-node availability; the database volume depends on that server. |
| Where are credentials? | Jenkins bindings provide the Docker Hub token and SSH key. Terraform uses temporary credentials from the Jenkins EC2 instance role. Git excludes tokens, private keys and Terraform state. |
| How would you troubleshoot? | Start at the failed stage, inspect output/screenshots/logs, then check image tags, SSH access, pod events/readiness and API health. |
| How would you recover from a bad image? | Redeploy a previously verified tag and check health. Web deployments retain rollout history; API releases must remain compatible with the saved database. |

