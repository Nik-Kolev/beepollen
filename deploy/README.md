# Server

How the production host is built, so it can be rebuilt. One Ubuntu 24.04
droplet runs the two GHCR images from `compose.prod.yaml` behind Nginx; it has
no checkout of the repository and never builds. Secrets appear here by name
only.

## 1. Base

As root, on a fresh droplet whose login is an SSH key with password login off.

Packages, with the image's unattended upgrades left on:

```bash
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get -y -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold upgrade
```

They reboot the box at 04:00 when an update needs it, since a new kernel or
libc is otherwise never loaded; the app's `unless-stopped` brings it back:

```bash
printf 'Unattended-Upgrade::Automatic-Reboot "true";\nUnattended-Upgrade::Automatic-Reboot-Time "04:00";\n' \
  > /etc/apt/apt.conf.d/52unattended-reboot
apt-config dump | grep Automatic-Reboot
```

A 4 GB swap file, kept for spikes:

```bash
fallocate -l 4G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo "/swapfile none swap sw 0 0" >> /etc/fstab
echo "vm.swappiness=10" > /etc/sysctl.d/99-swappiness.conf
sysctl -p /etc/sysctl.d/99-swappiness.conf
timedatectl set-timezone Europe/Sofia
```

A `deploy` user with passwordless sudo, since its login is key-only. Test its
login before root login is turned off, or the box locks you out:

```bash
adduser --disabled-password --gecos "" deploy
usermod -aG sudo deploy
echo "deploy ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/90-deploy
chmod 440 /etc/sudoers.d/90-deploy
visudo -cf /etc/sudoers.d/90-deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
install -m 600 -o deploy -g deploy /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
```

Everything below runs as `deploy`. The firewall allows SSH before it is
enabled, or the session drops. Docker publishes ports past UFW's rules, which
is why `compose.prod.yaml` binds the app to `127.0.0.1:3000`:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo apt-get install -y fail2ban
sudo systemctl enable --now fail2ban
```

Docker Engine and Compose from Docker's own repository:

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
. /etc/os-release
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker deploy
```

The group applies from the next login, so reconnect before running Docker as
`deploy`. Both GHCR packages are public and pull without `docker login`.

Root and passwords off, in a drop-in that sorts first so it wins:

```bash
printf "PermitRootLogin no\nPasswordAuthentication no\nKbdInteractiveAuthentication no\n" \
  | sudo tee /etc/ssh/sshd_config.d/00-beepollen.conf
printf "AllowTcpForwarding no\nAllowAgentForwarding no\nX11Forwarding no\n" \
  | sudo tee /etc/ssh/sshd_config.d/10-no-forwarding.conf
sudo sshd -t && sudo systemctl reload ssh
```

Forwarding is off because nothing tunnels through the box. Root's copy of the
key goes once `deploy`'s login works from a fresh session:

```bash
sudo truncate -s 0 /root/.ssh/authorized_keys
```

## 2. DNS

A records for `@` and `www` point at the droplet, DNS only: a proxy in front
would show Nginx the proxy's addresses instead of buyers', and the order rate
limiter would count every buyer as one.

## 3. Nginx and HTTPS

```bash
sudo apt-get install -y nginx certbot python3-certbot-nginx
sudo rm -f /etc/nginx/sites-enabled/default
```

Certbot needs a port-80 site for both names before it can answer the
challenge, so a temporary one comes first; `certonly` takes the certificate
without editing any config:

```bash
printf 'server {\n    listen 80;\n    listen [::]:80;\n    server_name beepollen.bg www.beepollen.bg;\n    return 404;\n}\n' \
  | sudo tee /etc/nginx/sites-enabled/certbot-bootstrap
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --nginx -d beepollen.bg -d www.beepollen.bg \
  --email <the shop's address> --agree-tos --no-eff-email --non-interactive
sudo rm /etc/nginx/sites-enabled/certbot-bootstrap
```

Then install `nginx/beepollen.conf` from this folder as the site. The copies
in this file run from Git Bash or another POSIX shell on the developer's
machine: piped through Windows PowerShell 5.1, a file arrives with CRLF line
endings and the script fails on `bash\r`.

```bash
git show main:deploy/nginx/beepollen.conf | ssh <host> 'cat > /tmp/beepollen.conf'
```

```bash
sudo install -m 644 /tmp/beepollen.conf /etc/nginx/sites-available/beepollen
sudo ln -sf /etc/nginx/sites-available/beepollen /etc/nginx/sites-enabled/beepollen
sudo nginx -t && sudo systemctl reload nginx
sudo certbot renew --dry-run
```

The dry run comes after the real site is live, since that site's redirect is
what renewal meets.

HTTP and `www` redirect to `https://beepollen.bg`, a single host because the
Auth.js cookies belong to the host that set them. `X-Real-IP` and
`X-Forwarded-For` are overwritten with the peer's address, so a client cannot
hand the order rate limiter a fresh IP. A client IP over 10 requests a
second, beyond a burst of 20, is answered 429 rather than Nginx's default 503,
which reads as an outage. That limit counts whole addresses: if the droplet
is ever given an IPv6 address, one client holds a /64 of them and each gets
its own allowance, so key the zone on the /64 before adding an AAAA record.
The access log writes an IPv4 address with its last block zeroed and an IPv6
one as its first two groups, and both the path and the referrer without their
query strings, so an unsubscribe link's token and an admin search's `?q=`
stay out of it; each server block sets it, since one
at the site's top level would add a second log beside `nginx.conf`'s full-IP
one. `error.log` still names the full address and the request with its query
string, on errors only — an upstream that is down during a deploy, a request
over the rate limit. `/privacy` describes both logs and their 15 days, the
nginx package's logrotate keeping 14 daily files, so a change to either
changes it. That package ships `notifempty`, which skips an empty log on its
day, so a rarely written `error.log` would keep its last errors past the 15
days; switch it to `ifempty` and check the result:

```bash
sudo sed -i 's/^\tnotifempty$/\tifempty/' /etc/logrotate.d/nginx
grep -cw ifempty /etc/logrotate.d/nginx
sudo logrotate -d /etc/logrotate.d/nginx
```

Security headers come from `next.config.ts`, not from here, so they are not
sent twice.

## 4. The app

`~/beepollen` (mode 700) holds `compose.prod.yaml`, `deploy.sh`,
`backup.sh`, `disk-check.sh`, `email-check.sh` and `revalidate.sh` from this
folder and `.env` (mode 600, written under `umask 077`). Copy the first six
from `main`:

```bash
ssh <host> 'install -d -m 700 ~/beepollen'
git show main:compose.prod.yaml | ssh <host> 'cat > ~/beepollen/compose.prod.yaml'
git show main:deploy/deploy.sh | ssh <host> 'cat > ~/beepollen/deploy.sh && chmod 700 ~/beepollen/deploy.sh'
git show main:deploy/backup.sh | ssh <host> 'cat > ~/beepollen/backup.sh && chmod 700 ~/beepollen/backup.sh'
git show main:deploy/disk-check.sh | ssh <host> 'cat > ~/beepollen/disk-check.sh && chmod 700 ~/beepollen/disk-check.sh'
git show main:deploy/email-check.sh | ssh <host> 'cat > ~/beepollen/email-check.sh && chmod 700 ~/beepollen/email-check.sh'
git show main:deploy/revalidate.sh | ssh <host> 'cat > ~/beepollen/revalidate.sh && chmod 700 ~/beepollen/revalidate.sh'
```

`.env` holds the variables the README lists. `AUTH_SECRET`,
`EMAIL_TOKEN_SECRET` and `REVALIDATE_SECRET` are generated on the server with
`openssl rand -base64 48 | tr -d "\n/+="`, never typed or printed; the Google
client's ID and secret are piped in over SSH. `AUTH_URL` is
`https://beepollen.bg` and `AUTH_TRUST_HOST` is left out. `ORDERING_OPEN` is
`"false"`. `DATABASE_URL` comes from the compose file.

## 5. Deploy

```bash
~/beepollen/deploy.sh
```

It pulls the images, backs up the database with the new image before its
migrations run, restarts the stack, waits up to a minute for the site, then
calls the revalidate route with the secret the running container holds, and
exits non-zero if any step fails. A changed `compose.prod.yaml` is copied over
first, as in step 4.

`IMAGE_TAG=<full 40-character commit sha> ~/beepollen/deploy.sh` rolls back
to that build, but only while no migration has landed since: an older image on
a newer schema breaks. A rollback across a migration restores first — the
README's `stop web` and copy steps, without its `up -d`, which would start the
newer image and migrate the restored database again — and only then runs the
script with the old tag. In that order the script's own backup copies the
restored database rather than replacing the day's pre-migration copy with the
migrated one. Once the site answers, the script keeps the three most recently
built images of each kind on disk, plus any image a container still uses, such
as an older build just rolled back to, and removes the rest with any untagged
layers; a rollback further back pulls its tag from GHCR again, which
`deploy.sh` does first anyway. A removal that fails only warns, since the new
build is already live by then.

Each container's log is capped at three files of 10 MB in
`compose.prod.yaml`, since Docker's default `json-file` driver never rotates.
The cap applies to containers created after the file changed, so the first
deploy with it, which recreates them, is what brings the running ones under it.

Every push to `main` also runs it from GitHub: `image.yml`'s `deploy` job
waits for both images, then logs in as `deploy` with a key whose
`authorized_keys` line can run nothing but this script, and fails when the
script does. It sends the commit's sha as the SSH command, which the forced
command hands the script in `SSH_ORIGINAL_COMMAND`, so it deploys the images
that commit built rather than whatever `latest` names by the time it runs; the
script refuses anything there but a 40-character sha. Once the site answers on
a deployed tag, the script tags those images `latest` too, so the backup and
email checks, which run the `migrate` image with no tag, use the build that is
live. It copies no files, so a
changed `compose.prod.yaml` or script still goes over by hand first. The job's log is
public, so the script prints the container's log only to a terminal. Set it up
from the developer's machine with a fresh key made for it alone, outside any
working tree:

```bash
cd "$(mktemp -d)"
ssh-keygen -t ed25519 -N "" -C "github-actions deploy" -f deploy_key
gh secret set -R Nik-Kolev/beepollen DEPLOY_SSH_KEY < deploy_key
ssh <host> 'cat /etc/ssh/ssh_host_ed25519_key.pub' | sed 's/^/beepollen.bg /' | gh secret set -R Nik-Kolev/beepollen DEPLOY_KNOWN_HOSTS
( printf 'restrict,command="/home/deploy/beepollen/deploy.sh" '; cat deploy_key.pub ) \
  | ssh <host> 'cat >> ~/.ssh/authorized_keys'
rm deploy_key deploy_key.pub
```

`DEPLOY_KNOWN_HOSTS` is read from the host itself rather than scanned over the
network, so the job refuses any other machine answering for the name. Deleting
the key's line from `authorized_keys` switches deploys from GitHub off.

## 6. Nightly backup

`deploy`'s crontab runs `backup.sh` at 03:00 server time (Europe/Sofia),
logging to the journal tagged `beepollen-backup`. Re-running this replaces the
line rather than adding a second one:

```bash
( crontab -l 2>/dev/null | grep -v beepollen-backup; echo '0 3 * * * /home/deploy/beepollen/backup.sh 2>&1 | logger -t beepollen-backup' ) | crontab -
```

The pipe into `logger` makes every run exit 0 to cron, so the script reports
the backup's own exit status to the Healthchecks.io check whose ping URL is
`HEALTHCHECK_BACKUP_URL` in `.env`: a failure, or no ping at all by 04:00,
sends an alert email. The check's schedule is the cron line's — `0 3 * * *`,
Europe/Sofia, one hour's grace. Without the variable the backup runs and
nothing is pinged.

Read the runs with `sudo journalctl -t beepollen-backup`. A day keeps one copy,
the latest, so a deploy between 00:00 and 03:00 loses its pre-migration copy to
the nightly one: deploy after 03:00.

With `B2_KEY_ID` and `B2_APPLICATION_KEY` in `.env`, each new copy — the
nightly one and the one `deploy.sh` takes before migrating — is also uploaded to
Backblaze B2 as `beepollen-<day>-<UTC time>Z.db`, so a deploy's copy never
becomes a new version of that night's file, which the bucket's lifecycle would
delete. That lifecycle rule hides a file 89 days after upload and deletes it
one day after hiding, which is the 90 days `/privacy` promises; a longer rule
needs `/privacy` changed with it. Both scripts pass only those two variables into the container. The key
must be restricted to the backup bucket. An upload B2 answers with a timeout,
408, 429 or 5xx is tried three times in all, each from a fresh authorization,
as B2 asks of a busy pod. A B2 that hangs rather than answering can hold a
deploy's backup, and so the new image, for about a quarter of an hour; the old
container keeps serving meanwhile. A failed upload keeps the local copy and
exits 2: the nightly run pings Healthchecks with the failure, and a deploy
prints a warning and carries on. A `B2_KEY_ID` or `B2_APPLICATION_KEY` line the
scripts cannot read fails the nightly run too: they take `NAME=value` or
`NAME="value"`, nothing else. Without either variable nothing leaves the host
and the journal says the upload was skipped.

## 7. Disk check

A full disk stops the database, the backups and the logs at once, while the
site can still answer UptimeRobot. `disk-check.sh` reads how full `/` is, in
space and in inodes — Docker's many small layer files can use up the inodes
first — and pings the Healthchecks.io check whose URL is
`HEALTHCHECK_DISK_URL` in `.env`: a success while the larger of the two is up
to 80%, `/fail` above it or when `df` gives no number for space, with both
percentages as the ping's body. Without the variable it only prints the line.
It runs every hour from `deploy`'s crontab:

```bash
( crontab -l 2>/dev/null | grep -v beepollen-disk; echo '0 * * * * /home/deploy/beepollen/disk-check.sh 2>&1 | logger -t beepollen-disk' ) | crontab -
```

The check's schedule is the cron line's — `0 * * * *`, Europe/Sofia, one
hour's grace — so a dead cron alerts as well as a full disk. Read the runs with
`sudo journalctl -t beepollen-disk`.

## 8. Email check

Resend's free plan sends 100 emails a day, and each order sends two. The app
records every send that reached Resend, its outcome and time only, and
`email-check.sh` counts the sent ones of the last 24 hours in the `migrate`
container (`npm run email:count`). It pings the Healthchecks.io check whose URL
is `HEALTHCHECK_EMAIL_URL` in `.env`: a success under 80, `/fail` from 80 or
when the count does not run, with the count as the ping's body. Healthchecks
emails only when the check goes down, so nothing arrives while the count is
low. It runs every hour from `deploy`'s crontab, at half past so it never meets
the disk check:

```bash
( crontab -l 2>/dev/null | grep -v beepollen-email; echo '30 * * * * /home/deploy/beepollen/email-check.sh 2>&1 | logger -t beepollen-email' ) | crontab -
```

The check's schedule is `30 * * * *`, Europe/Sofia, one hour's grace. Read the
runs with `sudo journalctl -t beepollen-email`.

## 9. Nightly revalidate

A promotion's dates are calendar days in Europe/Sofia, but the shop pages are
prerendered, so a promotion that starts or ends at midnight shows only after
something re-renders them. `revalidate.sh` calls the revalidate route with the
secret the running container holds, as `deploy.sh` does, one minute past
midnight from `deploy`'s crontab:

```bash
( crontab -l 2>/dev/null | grep -v beepollen-revalidate; echo '1 0 * * * /home/deploy/beepollen/revalidate.sh 2>&1 | logger -t beepollen-revalidate' ) | crontab -
```

Read the runs with `sudo journalctl -t beepollen-revalidate`.
