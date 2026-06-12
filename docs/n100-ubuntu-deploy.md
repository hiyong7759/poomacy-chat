# N100 Ubuntu 배포

이 문서는 RAM 8GB Intel N100 장비에서 사내 챗봇을 상시 실행하는 기준입니다.
목표 구성은 다음과 같습니다.

- Ubuntu Server LTS
- Node.js 18 이상
- 서버에서 Codex CLI 로그인 완료
- `systemd`로 Node 앱 상시 실행
- Cloudflare Tunnel로 `http://127.0.0.1:3030`을 HTTPS 주소로 노출

## 1. 서비스 사용자 생성

```bash
sudo adduser --disabled-password --gecos "" codexbot
sudo mkdir -p /opt/poomacy-chat
sudo chown -R codexbot:codexbot /opt/poomacy-chat
```

프로젝트를 아래 경로로 복사합니다.

```text
/opt/poomacy-chat
```

복사 후 소유자를 다시 맞춥니다.

```bash
sudo chown -R codexbot:codexbot /opt/poomacy-chat
```

## 2. 런타임 설치

Node.js 18 이상, Git, Codex CLI, `cloudflared`를 설치합니다.

Node.js는 OS 패키지가 충분히 최신이면 그대로 사용해도 됩니다.

```bash
node --version
```

이 앱은 Node.js 18 이상이 필요합니다.

## 3. 앱 설정

```bash
sudo -iu codexbot
cd /opt/poomacy-chat
cp deploy/env.n100.example .env
mkdir -p data/codex-workspace
```

`.env`를 수정합니다.

```bash
nano .env
```

N100 8GB 기준 시작값은 아래를 권장합니다.

```env
HOST=127.0.0.1
CODEX_MAX_CONCURRENT=3
CODEX_TIMEOUT_MS=300000
```

`SESSION_SECRET`에는 실제 랜덤 값을 넣습니다.

```bash
openssl rand -hex 32
```

Cloudflare Tunnel을 첫 관리자 생성 전에 먼저 열 가능성이 있으면 `BOOTSTRAP_TOKEN`도 랜덤 값으로 설정합니다. 운영 모드에서는 프록시/터널을 거친 첫 관리자 생성 요청이 토큰 없이 차단됩니다.

```bash
openssl rand -hex 24
```

## 4. Codex 로그인

서비스를 실행할 사용자와 같은 사용자로 로그인해야 합니다.

```bash
sudo -iu codexbot
codex login
codex --version
```

운영 서비스는 반드시 이 사용자로 실행하세요. Codex 로그인 상태는 해당 사용자의 홈 디렉터리에 저장됩니다.

## 5. 로컬 테스트

```bash
sudo -iu codexbot
cd /opt/poomacy-chat
npm start
```

다른 터미널에서 확인합니다.

```bash
curl -I http://127.0.0.1:3030
```

브라우저에서 `http://127.0.0.1:3030`을 열어 첫 관리자 계정을 만듭니다. `BOOTSTRAP_TOKEN`을 설정했다면 초기 생성 화면의 토큰 칸에 같은 값을 입력합니다.

테스트가 끝나면 `Ctrl+C`로 포그라운드 서버를 종료합니다.

## 6. systemd 서비스 등록

```bash
sudo cp /opt/poomacy-chat/deploy/poomacy-chat.service /etc/systemd/system/poomacy-chat.service
sudo systemctl daemon-reload
sudo systemctl enable --now poomacy-chat
```

상태와 로그를 확인합니다.

```bash
sudo systemctl status poomacy-chat
sudo journalctl -u poomacy-chat -f
```

## 7. Cloudflare Tunnel 설정

로그인 후 터널을 생성합니다.

```bash
sudo -iu codexbot
cloudflared tunnel login
cloudflared tunnel create poomacy-chat
cloudflared tunnel route dns poomacy-chat chat.example.com
```

템플릿을 복사합니다.

```bash
sudo -iu codexbot
mkdir -p ~/.cloudflared
cp /opt/poomacy-chat/deploy/cloudflared-config.yml ~/.cloudflared/config.yml
nano ~/.cloudflared/config.yml
```

아래 값을 실제 값으로 바꿉니다.

예:

- `chat.example.com` -> 실제 접속 도메인
- `<TUNNEL_ID>` -> 생성된 인증 파일명

터널을 테스트합니다.

```bash
sudo -iu codexbot
cloudflared tunnel run poomacy-chat
```

정상 동작하면 서비스로 등록합니다.

```bash
sudo cp /opt/poomacy-chat/deploy/cloudflared-poomacy-chat.service /etc/systemd/system/cloudflared-poomacy-chat.service
sudo systemctl daemon-reload
sudo systemctl enable --now cloudflared-poomacy-chat
sudo journalctl -u cloudflared-poomacy-chat -f
```

## 8. 운영값

처음에는 아래 값으로 시작합니다.

```env
CODEX_MAX_CONCURRENT=3
```

사용자 대기가 길고 장비 상태가 안정적이면 `4` 또는 `5`까지 올려봅니다.
응답 실패가 늘거나, 스왑이 발생하거나, Codex가 불안정해지면 `3`으로 되돌립니다.

운영 중 자주 볼 명령은 아래와 같습니다.

```bash
free -h
df -h
sudo journalctl -u poomacy-chat -n 100
sudo journalctl -u cloudflared-poomacy-chat -n 100
```

## 9. 백업

아래 디렉터리를 정기적으로 백업합니다.

```text
/opt/poomacy-chat/data
```

이 디렉터리에는 사용자, 세션, 대화, Codex 작업 디렉터리 상태가 들어 있습니다.
앱은 시작 시 `data` 디렉터리는 `700`, 내부 JSON 파일은 `600` 권한으로 보정하지만, 백업 파일도 같은 수준으로 제한하세요.
