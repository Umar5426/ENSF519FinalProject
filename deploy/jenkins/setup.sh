#!/usr/bin/env bash
# Run on an Ubuntu 24.04 x86_64 Jenkins host.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
    echo "Run this script with sudo."
    exit 1
fi
source /etc/os-release
if [ "$ID" != ubuntu ] || [ "$VERSION_ID" != 24.04 ] || [ "$(uname -m)" != x86_64 ]; then
    echo "This setup expects Ubuntu 24.04 on x86_64."
    exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y ca-certificates curl gnupg git unzip xz-utils \
    fontconfig openjdk-21-jre-headless python3-venv

# Retain the Docker packages already used for Assignment 3.
if ! command -v docker > /dev/null 2>&1; then
    apt-get install -y docker.io docker-buildx
fi
if ! docker buildx version > /dev/null 2>&1; then
    if dpkg-query --show docker-ce-cli > /dev/null 2>&1; then
        apt-get install -y docker-buildx-plugin
    elif dpkg-query --show docker.io > /dev/null 2>&1; then
        apt-get install -y docker-buildx
    else
        echo "Install the Buildx plugin matching your existing Docker installation, then rerun this script."
        exit 1
    fi
fi
install -d -m 0755 /etc/apt/keyrings

curl -fsSL https://pkg.jenkins.io/debian-stable/jenkins.io-2026.key \
    -o /etc/apt/keyrings/jenkins-keyring.asc
printf '%s\n' 'deb [signed-by=/etc/apt/keyrings/jenkins-keyring.asc] https://pkg.jenkins.io/debian-stable binary/' \
    > /etc/apt/sources.list.d/jenkins.list

curl -fsSL https://apt.releases.hashicorp.com/gpg \
    | gpg --dearmor --yes -o /etc/apt/keyrings/hashicorp.gpg
printf '%s\n' 'deb [arch=amd64 signed-by=/etc/apt/keyrings/hashicorp.gpg] https://apt.releases.hashicorp.com noble main' \
    > /etc/apt/sources.list.d/hashicorp.list

apt-get update
apt-get install -y jenkins terraform

node_download_dir="$(mktemp -d)"
trap 'rm -rf "$node_download_dir"' EXIT
curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt -o "$node_download_dir/SHASUMS256.txt"
node_archive="$(awk '$2 ~ /linux-x64.tar.xz$/ {print $2; exit}' "$node_download_dir/SHASUMS256.txt")"
test -n "$node_archive"
curl -fsSL "https://nodejs.org/dist/latest-v22.x/$node_archive" -o "$node_download_dir/$node_archive"
(
    cd "$node_download_dir"
    awk -v archive="$node_archive" '$2 == archive' SHASUMS256.txt | sha256sum --check -
)
tar -xJf "$node_download_dir/$node_archive" --strip-components=1 -C /usr/local

python3 -m venv /opt/ensf519-tools
/opt/ensf519-tools/bin/pip install --disable-pip-version-check ansible-core==2.19.3
ln -sfn /opt/ensf519-tools/bin/ansible-playbook /usr/local/bin/ansible-playbook
ln -sfn /opt/ensf519-tools/bin/ansible /usr/local/bin/ansible

usermod -aG docker jenkins
systemctl enable --now docker jenkins
systemctl restart jenkins
echo "Jenkins is running on port 8080. Finish the setup wizard and configure the Pipeline job described in README.md."
echo "Read the initial password privately with: sudo cat /var/lib/jenkins/secrets/initialAdminPassword"
