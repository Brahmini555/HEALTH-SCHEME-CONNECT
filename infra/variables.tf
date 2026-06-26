variable "aws_region" {
  description = "AWS region to deploy into"
  default     = "ap-south-1" # Mumbai - closest region to India for this app
}

variable "project_name" {
  description = "Short name used as a prefix for all resources"
  default     = "health-scheme"
}

variable "frontend_bucket_name" {
  description = "Globally-unique S3 bucket name for the React frontend. Change this - S3 names must be unique across ALL of AWS."
  default     = "health-scheme-frontend-CHANGE-ME-12345"
}

variable "db_name" {
  description = "Postgres database name"
  default     = "health_scheme_hub"
}

variable "db_username" {
  description = "Master username for RDS"
  default     = "hsh_admin"
}

variable "db_instance_class" {
  description = "RDS instance size. db.t4g.micro is Free Tier eligible for 12 months."
  default     = "db.t4g.micro"
}

variable "container_port" {
  description = "Port the Express app listens on inside the container"
  default     = 3000
}

variable "gemini_api_key" {
  description = "Google Gemini API key for the AI chatbot feature"
  type        = string
  sensitive   = true
  default     = ""
}

variable "jwt_secret" {
  description = "Secret used to sign JWTs. Generate with: openssl rand -base64 48"
  type        = string
  sensitive   = true
}
