# 아키텍처

## 요청 흐름

1. 브라우저가 사용자 메시지를 `POST /api/conversations/:id/messages`로 보냅니다.
2. 서버가 사용자 메시지를 저장합니다.
3. 서버가 장기 실행 중인 `codex app-server --stdio` 프로세스를 시작하거나 재사용합니다.
4. JSON-RPC 알림을 브라우저용 Server-Sent Events로 변환합니다.
5. 최종 답변 메시지와 Codex thread id를 저장합니다.

사용자가 이전 메시지를 수정하거나 답변을 재생성하면 서버는 해당 사용자 메시지 이후의 메시지를 제거하고 `codexThreadId`를 초기화합니다. 새 Codex thread를 시작할 때 최근 대화 transcript를 프롬프트에 포함해 브라우저의 수정된 대화 상태와 모델 컨텍스트를 다시 맞춥니다.

## Codex 프로세스 모델

Node 서버는 장기 실행되는 app-server 자식 프로세스 하나를 유지합니다.

```bash
codex app-server --stdio
```

새 대화:

- `initialize`
- `initialized`
- `thread/start`
- `turn/start`

서버 재시작 후 기존 대화:

- `thread/resume`
- `turn/start`

`CODEX_MAX_CONCURRENT`는 동시에 실행할 Codex turn 수를 제한합니다.
대화별 잠금은 같은 대화에서 두 개의 turn이 동시에 실행되는 것을 막습니다.

## 데이터 모델

데이터는 `data/` 아래 JSON 파일로 저장됩니다.

- `users.json`: 사용자와 PBKDF2 비밀번호 해시
- `sessions.json`: 로그인 세션
- `conversations.json`: 사용자 대화와 메시지

이 방식은 MVP를 외부 의존성 없이 단순하게 유지하기 위한 선택입니다.
정식 운영 규모가 커지면 PostgreSQL 같은 관리형 데이터 저장소로 옮기는 것을 권장합니다.
