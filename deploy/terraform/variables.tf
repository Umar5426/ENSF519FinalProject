variable "region" {
  type    = string
  default = "us-east-1"
}

variable "instance_type" {
  type    = string
  default = "t3.medium"
}

variable "ssh_public_key" {
  description = "Public half of the SSH private key stored in Jenkins."
  type        = string
  validation {
    condition     = can(regex("^ssh-(rsa|ed25519) ", var.ssh_public_key))
    error_message = "Supply an RSA or Ed25519 SSH public key."
  }
}

variable "jenkins_cidr" {
  description = "Jenkins outbound public IPv4 address, restricted to /32."
  type        = string
  validation {
    condition     = can(cidrnetmask(var.jenkins_cidr)) && can(regex("/32$", var.jenkins_cidr))
    error_message = "Restrict SSH to the Jenkins IPv4 address with /32."
  }
}

variable "storefront_cidr" {
  description = "Addresses allowed to visit the demonstration storefronts."
  type        = string
  default     = "0.0.0.0/0"
}
