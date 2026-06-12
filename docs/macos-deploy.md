# macOS 사내 서버 배포

이 문서는 맥을 회사 내부에 두고 `poomacy-chat`을 외부에서 접속 가능한 사내 챗봇으로 운영하는 기준입니다.

권장 구조는 다음과 같습니다.

- macOS 상시 전원 연결
- Node.js 18 이상
- 서버를 실행할 macOS 사용자에서 Codex CLI 로그인 완료
- Node 앱은 `127.0.0.1:3030` 로컬에서만 실행
- 외부 접속은 HTTPS 터널, 회사 VPN, 또는 리버스 프록시가 담당
- `launchd`로 앱과 터널을 재부팅 후 자동 실행

## 0. 외부 접속 방식 선택

가장 무난한 방식은 Cloudflare Tunnel + Cloudflare Access입니다. 사내 공유기에서 포트를 열지 않아도 되고, HTTPS와 사용자 접근 제한을 Cloudflare 쪽에서 붙일 수 있습니다. 다만 Cloudflare 계정과 도메인이 필요하므로 선택 기능으로 다룹니다.

회사 정책상 외부 SaaS 터널을 쓰기 어렵다면 회사 VPN 또는 방화벽/리버스 프록시를 사용하세요. 이 경우에도 앱의 `HOST`는 기본적으로 `127.0.0.1`로 두고, 공개 경로는 VPN/프록시만 담당하게 하는 것이 안전합니다.

공유기 포트포워딩으로 맥의 `3030` 포트를 직접 여는 방식은 권장하지 않습니다. 꼭 필요하면 `443 -> Caddy/nginx -> 127.0.0.1:3030` 구조로 두고, HTTPS와 접근 제한을 먼저 준비하세요.

## 1. 맥 준비

맥은 서버처럼 계속 켜져 있어야 합니다.

```bash
xcode-select --install
```

Homebrew가 없다면 설치한 뒤 Node.js와 선택 도구를 설치합니다.

```bash
brew install node
brew install cloudflared
```

`cloudflared`는 Cloudflare Tunnel을 사용할 때만 필요합니다.

절전 때문에 서비스가 멈추지 않도록 전원 설정을 조정합니다.

```bash
sudo pmset -a sleep 0 disksleep 0
```

시스템 설정에서도 전원 연결 시 자동 잠자기를 끄는 것을 권장합니다.

## 2. 서비스 사용자와 프로젝트 위치

운영용 macOS 사용자를 하나 두는 편이 좋습니다. 이 문서는 사용자 이름을 `codexbot`으로 가정합니다.

프로젝트 위치는 아래 경로를 기준으로 합니다.

```text
/Users/codexbot/poomacy-chat
```

다른 사용자나 경로를 쓰면 `deploy/*.plist` 안의 `UserName`, `WorkingDirectory`, 로그 경로, Cloudflare 설정 경로를 함께 바꾸세요.

기존 장비에서 맥으로 복사할 때는 `node_modules`를 제외하고 복사합니다.

```bash
rsync -av --exclude node_modules ./poomacy-chat/ codexbot@MAC_HOST:/Users/codexbot/poomacy-chat/
```

맥에서 의존성을 다시 설치합니다.

```bash
cd /Users/codexbot/poomacy-chat
npm ci
mkdir -p data/codex-workspace logs
```

## 3. 앱 설정

```bash
cd /Users/codexbot/poomacy-chat
cp deploy/env.mac.example .env
```

`.env`를 열어 `SESSION_SECRET`을 실제 랜덤 값으로 바꿉니다.

```bash
openssl rand -hex 32
```

외부 터널이나 리버스 프록시를 첫 로그인 전에 먼저 열 가능성이 있으면 `BOOTSTRAP_TOKEN`도 랜덤 값으로 설정합니다. 운영 모드에서는 프록시/터널을 거친 첫 관리자 생성 요청이 토큰 없이 차단됩니다.

```bash
openssl rand -hex 24
```

처음 운영값은 아래처럼 보수적으로 시작합니다.

```env
HOST=127.0.0.1
CODEX_MAX_CONCURRENT=3
CODEX_TIMEOUT_MS=300000
```

맥 성능이 충분하고 응답 대기가 길면 `CODEX_MAX_CONCURRENT`를 4 또는 5로 올려볼 수 있습니다. 응답 실패가 늘거나 메모리 압박이 생기면 다시 3으로 낮추세요.

## 4. Codex 로그인

서비스를 실행할 사용자와 같은 사용자로 로그인해야 합니다.

```bash
cd /Users/codexbot/poomacy-chat
codex login
codex --version
```

`launchd`가 다른 사용자로 실행되면 Codex 로그인 상태를 찾지 못할 수 있습니다. `deploy/com.poomacy.chat.plist`의 `UserName`과 실제 로그인 사용자를 맞추세요.

## 5. 로컬 테스트

```bash
cd /Users/codexbot/poomacy-chat
npm start
```

다른 터미널에서 확인합니다.

```bash
curl -I http://127.0.0.1:3030
```

브라우저에서 `http://127.0.0.1:3030`을 열어 첫 관리자 계정을 만듭니다. `BOOTSTRAP_TOKEN`을 설정했다면 초기 생성 요청에도 같은 토큰을 포함해야 합니다. 테스트가 끝나면 `Ctrl+C`로 서버를 종료합니다.

## 6. Node 앱 launchd 등록

템플릿을 확인하고 경로가 맞는지 검사합니다.

```bash
cd /Users/codexbot/poomacy-chat
plutil -lint deploy/com.poomacy.chat.plist
```

등록합니다.

```bash
sudo cp deploy/com.poomacy.chat.plist /Library/LaunchDaemons/com.poomacy.chat.plist
sudo chown root:wheel /Library/LaunchDaemons/com.poomacy.chat.plist
sudo launchctl bootstrap system /Library/LaunchDaemons/com.poomacy.chat.plist
sudo launchctl enable system/com.poomacy.chat
sudo launchctl kickstart -k system/com.poomacy.chat
```

상태와 로그를 확인합니다.

```bash
sudo launchctl print system/com.poomacy.chat
tail -f /Users/codexbot/poomacy-chat/logs/app.err.log
```

서비스 파일을 수정한 뒤 다시 적용하려면 아래 순서로 재등록합니다.

```bash
sudo launchctl bootout system /Library/LaunchDaemons/com.poomacy.chat.plist
sudo cp deploy/com.poomacy.chat.plist /Library/LaunchDaemons/com.poomacy.chat.plist
sudo chown root:wheel /Library/LaunchDaemons/com.poomacy.chat.plist
sudo launchctl bootstrap system /Library/LaunchDaemons/com.poomacy.chat.plist
```

## 7. Cloudflare Tunnel로 외부 공개

이 단계는 선택입니다. Cloudflare를 쓰지 않는다면 회사 VPN 또는 기존 리버스 프록시 설정으로 `http://127.0.0.1:3030`에 연결하세요.

Cloudflare 계정에서 도메인을 사용할 수 있는 상태로 만든 뒤, `codexbot` 사용자로 로그인하고 터널을 생성합니다.

```bash
cloudflared tunnel login
cloudflared tunnel create poomacy-chat
cloudflared tunnel route dns poomacy-chat chat.example.com
```

설정 파일을 복사합니다.

```bash
mkdir -p /Users/codexbot/.cloudflared
cp deploy/cloudflared-config.yml /Users/codexbot/.cloudflared/config.yml
```

`/Users/codexbot/.cloudflared/config.yml`에서 아래 값을 바꿉니다.

- `chat.example.com`: 실제 접속 도메인
- `<TUNNEL_ID>`: 생성된 credential JSON 파일명
- `credentials-file`: `/Users/codexbot/.cloudflared/<TUNNEL_ID>.json`

예:

```yaml
tunnel: poomacy-chat
credentials-file: /Users/codexbot/.cloudflared/11111111-2222-3333-4444-555555555555.json

ingress:
  - hostname: chat.example.com
    service: http://127.0.0.1:3030
  - service: http_status:404
```

먼저 포그라운드로 테스트합니다.

```bash
cloudflared tunnel --config /Users/codexbot/.cloudflared/config.yml run poomacy-chat
```

정상 접속이 되면 터널도 `launchd`에 등록합니다.

```bash
plutil -lint deploy/com.poomacy.chat.cloudflared.plist
sudo cp deploy/com.poomacy.chat.cloudflared.plist /Library/LaunchDaemons/com.poomacy.chat.cloudflared.plist
sudo chown root:wheel /Library/LaunchDaemons/com.poomacy.chat.cloudflared.plist
sudo launchctl bootstrap system /Library/LaunchDaemons/com.poomacy.chat.cloudflared.plist
sudo launchctl enable system/com.poomacy.chat.cloudflared
sudo launchctl kickstart -k system/com.poomacy.chat.cloudflared
```

로그는 아래에서 확인합니다.

```bash
tail -f /Users/codexbot/poomacy-chat/logs/cloudflared.err.log
```

외부 공개 전에는 Cloudflare Access에서 허용 이메일, 회사 도메인, MFA 같은 접근 정책을 붙이는 것을 권장합니다.

## 8. 백업

정기 백업 대상은 아래 디렉터리입니다.

```text
/Users/codexbot/poomacy-chat/data
```

이 디렉터리에는 사용자, 세션, 대화, 회사 문서함, Codex 작업 디렉터리 상태가 들어 있습니다. `.env`도 별도 보관하되, `SESSION_SECRET`이 포함되므로 접근 권한을 제한하세요.
앱은 시작 시 `data` 디렉터리는 `700`, 내부 JSON 파일은 `600` 권한으로 보정하지만, 백업 파일도 같은 수준으로 제한하세요.

## 9. 운영 점검 명령

```bash
curl -I http://127.0.0.1:3030
sudo launchctl print system/com.poomacy.chat
tail -n 100 /Users/codexbot/poomacy-chat/logs/app.err.log
tail -n 100 /Users/codexbot/poomacy-chat/logs/cloudflared.err.log
df -h
top
```

서비스가 뜨지 않으면 먼저 `.env`의 `SESSION_SECRET`, `codex login` 사용자, `node`와 `codex` 실행 경로, `logs` 디렉터리 존재 여부를 확인하세요.
