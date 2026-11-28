terraform {
  required_version = ">= 1.10, < 2.0"

  backend "s3" {}

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project   = "ENSF519FinalProject"
      ManagedBy = "Terraform"
    }
  }
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

data "aws_availability_zones" "available" {
  state = "available"
}

resource "aws_vpc" "application" {
  cidr_block           = "10.51.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = "ensf519-final" }
}

resource "aws_subnet" "application" {
  vpc_id                  = aws_vpc.application.id
  cidr_block              = "10.51.1.0/24"
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = true
  tags                    = { Name = "ensf519-final" }
}

resource "aws_internet_gateway" "application" {
  vpc_id = aws_vpc.application.id
}

resource "aws_route_table" "application" {
  vpc_id = aws_vpc.application.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.application.id
  }
}

resource "aws_route_table_association" "application" {
  subnet_id      = aws_subnet.application.id
  route_table_id = aws_route_table.application.id
}

resource "aws_security_group" "application" {
  name_prefix = "ensf519-final-"
  description = "Jenkins SSH and the two storefront demonstrations"
  vpc_id      = aws_vpc.application.id
}

resource "aws_vpc_security_group_ingress_rule" "ssh" {
  security_group_id = aws_security_group.application.id
  description       = "SSH from Jenkins only"
  cidr_ipv4         = var.jenkins_cidr
  ip_protocol       = "tcp"
  from_port         = 22
  to_port           = 22
}

resource "aws_vpc_security_group_ingress_rule" "storefront" {
  for_each          = toset(["8080", "30080"])
  security_group_id = aws_security_group.application.id
  description       = "Course demonstration storefront"
  cidr_ipv4         = var.storefront_cidr
  ip_protocol       = "tcp"
  from_port         = tonumber(each.value)
  to_port           = tonumber(each.value)
}

resource "aws_vpc_security_group_egress_rule" "internet" {
  security_group_id = aws_security_group.application.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}

resource "aws_key_pair" "jenkins" {
  key_name_prefix = "ensf519-final-"
  public_key      = var.ssh_public_key
}

resource "aws_instance" "application" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.application.id
  vpc_security_group_ids = [aws_security_group.application.id]
  key_name               = aws_key_pair.jenkins.key_name

  metadata_options {
    http_tokens = "required"
  }

  root_block_device {
    volume_size           = 30
    volume_type           = "gp3"
    encrypted             = true
    delete_on_termination = true
  }

  # Keep the server during normal redeployments when Canonical publishes a new AMI.
  lifecycle {
    ignore_changes = [ami]
  }

  depends_on = [aws_route_table_association.application]
  tags       = { Name = "ensf519-final-app" }
}
