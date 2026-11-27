
#!/bin/bash
set -Eeuo pipefail

exec > >(tee -a /var/log/shelf-rakshak-setup.log) 2>&1

echo "Starting Shelf Rakshak EC2 setup..."

# Values supplied by Terraform
DATA_VOLUME_ID="${data_volume_id}"
REPOSITORY_URL="${repo_url}"
APP_DIR="/opt/shelf-rakshak"
DATA_DIR="/opt/shelf-rakshak-data"

# Update Ubuntu and install required packages
apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get upgrade -y

apt-get install -y \
  docker.io \
  docker-compose-v2 \
  git \
  e2fsprogs \
  util-linux \
  openssl

systemctl enable docker
systemctl start docker

# Wait for the EBS volume to become visible.
DATA_SERIAL="$${DATA_VOLUME_ID//-/}"
DATA_DEVICE=""

for attempt in $(seq 1 60); do
  while read -r name serial; do
    if [[ "$serial" == "$DATA_SERIAL" ]]; then
      DATA_DEVICE="/dev/$name"
      break
    fi
  done < <(lsblk -dn -o NAME,SERIAL)

  [[ -n "$DATA_DEVICE" ]] && break
  sleep 5
done

if [[ -z "$DATA_DEVICE" ]]; then
  echo "ERROR: EBS data volume was not detected."
  exit 1
fi

echo "Found EBS data volume: $DATA_DEVICE"

# Format only if the disk has no filesystem yet.
if ! blkid "$DATA_DEVICE"; then
  mkfs.ext4 -F "$DATA_DEVICE"
fi

mkdir -p "$DATA_DIR"

DATA_UUID=$(blkid -s UUID -o value "$DATA_DEVICE")

if ! grep -q "$DATA_UUID" /etc/fstab; then
  echo "UUID=$DATA_UUID $DATA_DIR ext4 defaults,nofail 0 2" >> /etc/fstab
fi

mount "$DATA_DIR"

# Clone the application repository.
if [[ ! -d "$APP_DIR/.git" ]]; then
  git clone --depth 1 "$REPOSITORY_URL" "$APP_DIR"
fi

# Create a strong application secret if one does not exist.
if [[ ! -f "$APP_DIR/.env" ]]; then
  SECRET_KEY=$(openssl rand -hex 48)
  printf 'SECRET_KEY=%s\n' "$SECRET_KEY" > "$APP_DIR/.env"
fi

if ! grep -q '^WEB_PORT=' "$APP_DIR/.env"; then
  echo 'WEB_PORT=80' >> "$APP_DIR/.env"
fi

chmod 600 "$APP_DIR/.env"

# Ensure Docker Compose uses the persistent EBS data directory.
cd "$APP_DIR"

if [[ ! -f docker-compose.yml ]]; then
  echo "ERROR: docker-compose.yml is missing from the GitHub repository."
  exit 1
fi

if ! grep -q "$DATA_DIR:/data" docker-compose.yml; then
  echo "ERROR: Update docker-compose.yml to mount $DATA_DIR:/data."
  exit 1
fi

# Build and start the application.
docker compose up -d --build

echo "Shelf Rakshak deployment setup completed."
