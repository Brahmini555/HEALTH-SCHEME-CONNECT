# Deploying Health Scheme Connect to AWS — A Real 3-Tier Production Guide

## 0. Read this first: what changed and why

You uploaded a project plus an AI-generated architecture doc describing ECS, RDS MySQL, S3, microservices, SNS, SQS, CloudFront, the works. That doc described a **dream architecture**, not your actual code. Here's the gap I found when I opened your zip:

| Claimed | Actually in your repo |
|---|---|
| 5 separate microservices | 1 Express app (`server.ts`) with 5 route files inside it |
| RDS MySQL, real persistence | In-memory JS arrays (`MOCK_HOSPITALS` etc.) — restarting the server wipes all data |
| Real authentication | `auth.ts` returned `"mock-jwt-token"` for literally any email/password |
| S3 image uploads | No upload code anywhere |
| `schema.sql` for MySQL | The file is actually **PostgreSQL** syntax (`JSONB`, `TEXT[]`) — would fail on MySQL |

None of this is a problem with your project idea — it's a normal side effect of building fast with AI assistance, where the *infra wishlist* and the *actual code* drift apart. The good news: your app's structure, your 51 real Indian health schemes, hospital data, and UI are all solid. We just need to make the backend **real** before we make it **live**.

I've already done the code work for you (see attached zip). This guide explains every piece, in order, so you understand *why*, not just *which buttons to click*. This is exactly the kind of "modular monolith → real database → real cloud" journey that real engineering teams go through, and it's a legitimate, honest story to tell in interviews — much stronger than claiming a Fargate microservices architecture you can't explain under questioning.

**What you'll actually deploy (the real 3-tier shape):**

```
                         Internet
                             │
              ┌──────────────┴───────────────┐
              │                               │
      S3 (React frontend)            Application Load Balancer
        "Presentation tier"                    │
                                        ECS Fargate (Express API)
                                         "Application tier"
                                                │
                                        RDS PostgreSQL (private subnet)
                                            "Data tier"
```

This is the textbook 3-tier model: **presentation → application → data**, each tier isolated, each independently scalable. It is also exactly what most real companies run for apps at this scale — not over-engineered, not under-engineered.

---

## 1. Mental model: the 5 layers you're stacking

Before any AWS console clicking, internalize this stack — it's the same stack for every cloud deployment you'll ever do:

1. **Code** — your app, runs the same locally and in the cloud
2. **Container** — packages code + runtime so "works on my machine" becomes "works everywhere" (Docker)
3. **Infrastructure** — the servers, network, database that run the container (Terraform creates these)
4. **Pipeline** — the automation that takes new code → builds it → ships it to infrastructure (GitHub Actions)
5. **Observability** — how you know it's actually working (CloudWatch logs, health checks)

We'll build all 5, in that order, because each depends on the one before it.

---

## 2. Prerequisites (do this once)

- [ ] AWS account with billing alarm set (Billing → Budgets → create a $10 budget alert — do this before anything else)
- [ ] AWS CLI installed, run `aws configure` with an IAM user's access key (not your root account)
- [ ] Terraform installed (`terraform -v` should work)
- [ ] Docker installed and running
- [ ] Node.js 20+ installed
- [ ] Your GitHub repo for this project, cloned locally

**IAM user setup (5 minutes, skip if you've done this before):**
1. AWS Console → IAM → Users → Create user → name it `terraform-deployer`
2. Attach policy `AdministratorAccess` for now (you'll scope this down later — see Section 9)
3. Create access key → choose "Command Line Interface (CLI)" → save the key/secret somewhere safe, you'll need it twice: once for `aws configure`, once as a GitHub Actions secret

---

## 3. Replace the project files with the corrected version

Unzip the file I generated (`health-scheme-connect-deployable.zip`) over your existing repo, or diff it against yours. Key new/changed files:

| File | What it does |
|---|---|
| `backend/data/pool.ts` | Real Postgres connection pool (replaces in-memory arrays) |
| `backend/middleware/auth.ts` | JWT verification middleware |
| `backend/routes/auth.ts` | Real bcrypt password hashing + JWT signing |
| `backend/routes/hospitals.ts`, `schemes.ts`, `reviews.ts` | Rewritten to run real SQL against Postgres |
| `backend/seed.ts` | Loads your existing 51 schemes + hospital mock data into real Postgres rows |
| `backend/schema.sql` | Added `password_hash` column to `users` |
| `Dockerfile`, `.dockerignore` | Containerizes the app |
| `infra/main.tf`, `infra/variables.tf` | Full corrected Terraform: VPC, RDS, ECS Fargate, ALB, Secrets Manager |
| `.github/workflows/deploy.yml` | CI/CD pipeline |
| `services/apiService.ts`, `services/authService.ts` | Fixed to call an absolute API URL (needed since frontend and backend now live on different domains) |
| `.env.example` | Documents every environment variable the app needs |

Install the new dependencies:

```bash
npm install
```

This pulls in `pg` (Postgres driver), `bcryptjs` (password hashing), `jsonwebtoken` (JWT), and `dotenv` (loads `.env` locally).

---

## 4. Run it locally with a real database first

**Never debug a broken deployment and broken code at the same time.** Get the database layer working on your laptop before touching AWS.

```bash
# Start a local Postgres in Docker — disposable, no install needed
docker run --name local-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 -d postgres:16

# Create the database
docker exec -it local-pg psql -U postgres -c "CREATE DATABASE health_scheme_hub;"

# Apply your schema
docker exec -i local-pg psql -U postgres -d health_scheme_hub < backend/schema.sql

# Copy and fill in your env file
cp .env.example .env
# Edit .env: paste your Gemini API key, generate a JWT_SECRET with:
openssl rand -base64 48

# Load all the mock data into real Postgres rows
npm run seed

# Start the app
npm run dev
```

Open `http://localhost:3000`. Try signing up a real account, logging in, searching hospitals, posting a review. **All of this should now be backed by real Postgres rows, not memory that disappears on restart.** Confirm with:

```bash
docker exec -it local-pg psql -U postgres -d health_scheme_hub -c "SELECT email FROM users;"
```

If you see your signup there — the data tier works. Don't move to AWS until this step is rock solid.

---

## 5. Containerize it (Docker)

Your `Dockerfile` is a multi-stage build:
- **Stage 1** installs all dependencies and runs `npm run build`, which compiles TypeScript and bundles the React frontend with Vite
- **Stage 2** copies only what's needed to *run* the app (not the build tools) into a smaller final image

Build and test it locally before pushing anywhere:

```bash
docker build -t health-scheme-app .
docker run -p 3000:3000 \
  -e NODE_ENV=production \
  -e DB_HOST=host.docker.internal \
  -e DB_USER=postgres \
  -e DB_PASSWORD=postgres \
  -e DB_NAME=health_scheme_hub \
  -e JWT_SECRET=$(openssl rand -base64 48) \
  -e GEMINI_API_KEY=your_key_here \
  health-scheme-app
```

(`host.docker.internal` lets the container reach the Postgres container running on your host — Mac/Windows Docker Desktop default; on Linux use `--add-host=host.docker.internal:host-gateway`.)

Confirm `http://localhost:3000/api/health` returns `{"status":"ok","db":"connected"}`. **This single endpoint is your most important debugging tool for the rest of this guide** — whenever something seems broken later, check this URL first.

---

## 6. Stand up the infrastructure (Terraform)

This is the part that actually creates AWS resources — and costs real money the moment you run `apply`. Read this whole section before running anything.

### 6.1 What `infra/main.tf` creates, in order

1. **VPC** with 2 public + 2 private subnets across 2 Availability Zones — production apps need 2 AZs for RDS (which requires a "subnet group" spanning AZs even with `multi_az = false`) and for ALB high availability
2. **NAT Gateway** so your private-subnet ECS tasks can reach the internet (to call the Gemini API) without being reachable *from* the internet
3. **Security groups** that only allow: internet → ALB (port 80), ALB → ECS task (port 3000), ECS task → RDS (port 5432). Nothing else gets through
4. **RDS PostgreSQL** in the private subnets, password auto-generated and stored in **Secrets Manager** (never appears in your Terraform files or git history)
5. **ECR** repository to hold your Docker image
6. **ECS Fargate cluster + service** — runs your container without you managing any EC2 servers
7. **Application Load Balancer** with a health check hitting `/api/health`
8. **S3 bucket** configured for static website hosting (your React frontend)

### 6.2 Why Fargate instead of the EC2 in your old `infra/main.tf`

Your original Terraform used a raw EC2 instance with a `user_data` script. That's a legitimate approach too, but it means **you** are responsible for patching the OS, restarting the process if it crashes, and SSH-ing in for every deploy. Fargate removes all of that — you hand AWS a container image and a CPU/memory size, and ECS keeps it running, restarts it on failure, and the AWS doc's own recommendation ("ECS Fargate... runs without managing servers") was actually correct, even though the Terraform that came with it didn't implement it. We fixed that gap.

### 6.3 Apply it

```bash
cd infra
terraform init
```

Create `infra/terraform.tfvars` (don't commit this — it has secrets):

```hcl
frontend_bucket_name = "health-scheme-frontend-yourname-2026"  # must be globally unique
jwt_secret            = "PASTE_OUTPUT_OF_openssl_rand_-base64_48"
gemini_api_key        = "your-gemini-api-key"
```

```bash
terraform plan    # review what it WILL create — read this output carefully
terraform apply   # type 'yes' when prompted
```

This takes 5–10 minutes (RDS is the slow part). When done, note the outputs:

```bash
terraform output
```

You'll see `alb_dns_name`, `frontend_website_endpoint`, `ecr_repository_url`, `rds_endpoint`. Save these — you need them in the next steps.

**Cost check-in:** at this point you're running roughly: NAT Gateway (~$32/mo), RDS db.t4g.micro (free tier first 12 months, then ~$13/mo), ALB (~$16/mo), ECS Fargate 0.25vCPU/512MB (~$9/mo if always-on). **This is not a "$0 forever" setup** — the NAT Gateway and ALB are the two line items that bite beginners. Section 10 covers how to tear this down between study sessions.

---

## 7. Get your code running on that infrastructure

### 7.1 Push the Docker image to ECR

```bash
aws ecr get-login-password --region ap-south-1 | \
  docker login --username AWS --password-stdin <your-ecr-repository-url-without-the-tag>

docker tag health-scheme-app:latest <ecr_repository_url>:latest
docker push <ecr_repository_url>:latest
```

### 7.2 Run the seed script against RDS (one-time)

RDS is in a private subnet — your laptop can't reach it directly. The cleanest beginner-friendly way to seed it is a temporary bastion approach using ECS Exec, but the simplest first time through is:

1. Temporarily add a rule to the RDS security group allowing your laptop's IP on port 5432 (AWS Console → EC2 → Security Groups → find `health-scheme-rds-sg` → edit inbound rules → add your IP)
2. Temporarily set `publicly_accessible = true` on the `aws_db_instance.main` resource and re-run `terraform apply` — or just connect via an SSH tunnel through a tiny temporary EC2 instance in the public subnet if you want to keep `publicly_accessible = false` (more correct, more steps)
3. Get the DB password: `aws secretsmanager get-secret-value --secret-id health-scheme/db-credentials --query SecretString --output text`
4. Run against the real endpoint:
   ```bash
   DB_HOST=<rds_endpoint> DB_USER=hsh_admin DB_PASSWORD=<from secrets manager> \
   DB_NAME=health_scheme_hub NODE_ENV=production npm run seed
   ```
5. **Undo step 1** — remove the temporary inbound rule, or set `publicly_accessible = false` back. Leaving RDS open to your home IP indefinitely is the single most common way beginner AWS projects get their database wiped by a bot.

### 7.3 Force ECS to pick up the image

```bash
aws ecs update-service --cluster health-scheme-cluster --service health-scheme-service --force-new-deployment
```

Watch it come up:

```bash
aws ecs describe-services --cluster health-scheme-cluster --services health-scheme-service \
  --query 'services[0].deployments'
```

Then hit `http://<alb_dns_name>/api/health` in your browser. `{"status":"ok","db":"connected"}` means application tier ↔ data tier are talking.

### 7.4 Deploy the frontend to S3

```bash
VITE_API_BASE_URL=http://<alb_dns_name> npm run build
aws s3 sync dist/ s3://<your-frontend-bucket-name> --delete
```

Visit `http://<frontend_website_endpoint>`. This is your live app.

---

## 8. Automate it (CI/CD with GitHub Actions)

Doing steps 7.1–7.4 by hand every time you change code doesn't scale. `.github/workflows/deploy.yml` automates exactly those steps on every push to `main`.

**GitHub repo setup** (Settings → Secrets and variables → Actions → New repository secret):

| Secret name | Value |
|---|---|
| `AWS_ACCESS_KEY_ID` | from your IAM user |
| `AWS_SECRET_ACCESS_KEY` | from your IAM user |
| `AWS_S3_BUCKET` | your frontend bucket name |
| `API_BASE_URL` | `http://<alb_dns_name>` |

Push to `main` and watch the Actions tab. The pipeline:
1. Builds your Docker image, pushes to ECR, tells ECS to redeploy with the new image, waits for it to be healthy
2. Builds the React frontend (baking in the API URL), syncs it to S3

This is the automation tier — once it's green, "deploying" means "git push."

---

## 9. What to learn next, in order

Don't try to do all of this at once — this is the order that builds understanding correctly:

1. **HTTPS** — right now your app is plain HTTP. Get a domain (Route 53 or any registrar), request a free cert in **ACM**, add an HTTPS listener to the ALB, redirect HTTP→HTTPS. This is also when "Route53 (DNS) → ACM Certificate → HTTPS" from your original doc actually becomes real.
2. **CloudFront in front of S3** — gives you HTTPS for the frontend too, plus real CDN caching. Cheap and a big resume point.
3. **Scope down the IAM policy** — replace `AdministratorAccess` on your deploy user with a custom policy listing only `ecs:*`, `ecr:*`, `s3:*` on your specific bucket, `secretsmanager:GetSecretValue` on your specific secrets. This is the single biggest "I understand security" signal in an interview.
4. **CloudWatch Alarms + SNS** — alert yourself by email/SMS when CPU is high or the ECS service has zero healthy tasks.
5. **Auto Scaling** — add an `aws_appautoscaling_target`/`policy` pair on the ECS service so `desired_count` grows under load. Now the diagram's "CPU > 70% → scale 2→4→6" claim is real.
6. **Multi-AZ RDS** — flip `multi_az = true` once you're comfortable, for real production durability (this roughly doubles RDS cost).
7. **S3 for actual file uploads** — your schema has `image`/`logo_url` columns but no upload code exists. Add a `POST /api/hospitals/:id/image` route using `multer` + the AWS SDK's S3 client, store the returned URL in the `hospitals.image` column. This is also exactly how the original doc's "store only the URL in RDS" pattern is meant to work.

Each of these is a self-contained weekend project. Resist doing all 7 before you've shown step 6 working end-to-end once — a smaller thing that fully works is worth more, both for learning and for your resume, than a sprawling thing that's half-wired.

---

## 10. Cost control between sessions

You don't need to pay for idle infrastructure while you're not actively working on this.

**Cheap to leave running:** ECR, S3, Secrets Manager (pennies/month).
**Expensive to leave running:** NAT Gateway, ALB, RDS, ECS (these are charged per-hour whether or not anyone visits your site).

```bash
# Pause without destroying (keeps your data, stops paying for NAT/ALB/ECS):
terraform destroy -target=aws_ecs_service.app -target=aws_nat_gateway.main -target=aws_lb.main
# RDS itself can be stopped (not destroyed) from the console for up to 7 days at a time, free of compute charges

# Full teardown when you're done with the project entirely:
terraform destroy
```

Always run `terraform plan` before `apply` or `destroy` so you know exactly what's about to change — that habit alone prevents most expensive AWS mistakes.

---

## 11. Quick interview-readiness checklist

Once this is live, you can honestly say, and explain in detail if asked:
- "I run a 3-tier architecture: React on S3, an Express API on ECS Fargate behind an ALB, and PostgreSQL on RDS in private subnets."
- "The database has no public IP — only the application tier's security group can reach it on port 5432."
- "Secrets like the DB password and JWT signing key are in Secrets Manager, injected as environment variables at container start — never committed to git."
- "CI/CD is GitHub Actions: push to main builds a Docker image, pushes to ECR, and triggers a zero-downtime ECS deployment."
- "Auth uses bcrypt-hashed passwords and signed JWTs verified on protected routes."

That's a real, defensible architecture — smaller than the original wishlist, but every word of it is true, which is worth far more than a bigger diagram you can't back up.
