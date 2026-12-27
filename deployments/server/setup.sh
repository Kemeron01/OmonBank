#!/usr/bin/env bash
# Готовит чистый сервер Ubuntu 24.04. Запускать от root, можно повторно:
#   setup.sh ДОМЕН EMAIL_АДМИНИСТРАТОРА 'ПУБЛИЧНЫЙ КЛЮЧ ДЛЯ GITHUB'
set -euo pipefail

domain=${1:?Укажите домен, например omonbank-demo.uz}
email=${2:?Укажите email администратора банка}
key=${3:?Укажите публичный ключ для деплоя: ssh-ed25519 ...}
repo=${REPO:-https://github.com/Kemeron01/OmonBank.git}
dir=/opt/omonbank

[[ $EUID == 0 ]] || { echo "Запустите от root." >&2; exit 1; }
[[ $domain =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || { echo "Домен нужен без https:// и без /" >&2; exit 1; }
[[ $key == ssh-ed25519\ * && $key != *$'\n'* ]] || { echo "Нужен ключ из файла .pub, он начинается с ssh-ed25519" >&2; exit 1; }

echo "== Программы"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -qy docker.io docker-buildx docker-compose-v2 git ufw unattended-upgrades cron
systemctl enable --now docker cron

echo "== Файрвол: открыты только SSH и сайт"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# Вход по паролю выключается, только если ключ уже есть, иначе можно остаться без доступа.
if [[ -s /root/.ssh/authorized_keys ]]; then
  echo "PasswordAuthentication no" > /etc/ssh/sshd_config.d/00-omonbank.conf
  sshd -t && systemctl try-reload-or-restart ssh
else
  echo "Внимание: у root нет SSH-ключа, вход по паролю остаётся включён."
fi

if [[ ! -e /swapfile ]]; then
  echo "== Файл подкачки 2 ГБ, чтобы сборке хватило памяти"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile > /dev/null && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== Пользователь deploy и код"
id deploy &> /dev/null || useradd --create-home --shell /bin/bash deploy
usermod -aG docker deploy
install -d -o deploy -g deploy "$dir"
install -d -o deploy -g deploy -m 700 /var/backups/omonbank /home/deploy/.ssh
[[ -d $dir/.git ]] || sudo -u deploy git clone --quiet --branch staging "$repo" "$dir"

# Этим ключом можно только запустить деплой: ни терминала, ни других команд.
echo "command=\"$dir/deployments/server/deploy.sh\",restrict $key" > /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys

env=$dir/deployments/.env
if [[ ! -e $env ]]; then
  echo "== Пароли"
  install -o deploy -g deploy -m 600 /dev/null "$env"
  cat > "$env" << EOF
DOMAIN=$domain
MYSQL_ROOT_PASSWORD=$(openssl rand -hex 24)
MYSQL_PASSWORD=$(openssl rand -hex 24)
ADMIN_EMAIL=$email
ADMIN_PASSWORD=$(openssl rand -hex 12)
EOF
fi

echo "0 22 * * * deploy $dir/deployments/server/backup.sh 2>&1 | logger -t omonbank-backup" > /etc/cron.d/omonbank

echo "== Запуск, первый раз это несколько минут"
sudo -u deploy "$dir/deployments/server/deploy.sh"

echo
echo "Готово: https://$domain"
echo "Администратор: $email. Пароль показывает команда: grep ADMIN_PASSWORD $env"
