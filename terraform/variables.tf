
variable "aws_region" {
  description = "AWS deployment region"
  type        = string
  default     = "ap-south-1"
}

variable "project_name" {
  description = "Project name used for AWS resources"
  type        = string
  default     = "shelf-rakshak"
}

variable "environment" {
  description = "Deployment environment"
  type        = string
  default     = "production"
}

variable "instance_type" {
  description = "EC2 instance type"
  type        = string
  default     = "t3.small"
}

variable "root_volume_size" {
  description = "EC2 root disk size in GB"
  type        = number
  default     = 20
}

variable "data_volume_size" {
  description = "Persistent application data disk size in GB"
  type        = number
  default     = 10
}

variable "allowed_http_cidr" {
  description = "CIDR allowed to access the web application"
  type        = string
  default     = "0.0.0.0/0"
}

variable "enable_ssh" {
  description = "Whether SSH access should be enabled"
  type        = bool
  default     = false
}
