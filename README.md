# Poomacy Chat

사내 25명 규모의 ChatGPT형 챗봇 MVP입니다. 브라우저 UI는 Node 내장 HTTP 서버로 제공하고, 모델 응답은 장기 실행 `codex app-server --stdio` 프로세스에 JSON-RPC로 연결합니다.

## 구성

- 사용자별 로그인, 첫 실행 관리자 부트스트랩
- 대화 목록, 대화 생성, 제목 수정, 삭제
- 메시지 저장, 응답 생성 중지, SSE 기반 응답 스트림
- 메시지 복사, 코드 블록 복사, 사용자 메시지 수정 후 재생성
- assistant 답변 재생성, Markdown 답변 렌더링
- HTML 발표자료/HTML 페이지/Markdown 문서 아티팩트 생성 프리셋
- 생성된 assistant 아티팩트를 Markdown/HTML 파일로 다운로드
- 대화 내용 검색, 대화 전체 복사
- 텍스트/CSV/PDF/XLSX 파일 첨부와 첨부 내용 검색
- 회사 문서함 업로드/검색 및 질문 시 관련 사내 문서 조각 자동 참고
- 회사 문서는 타입별 구조화 후 정확 검색 + 키워드/BM25 계열 점수 + 로컬 n-gram 벡터 유사도를 섞은 하이브리드 검색 사용
- 기술/제품/API 질문에서 공식 문서와 웹 문맥 자동 참고(외부 조회 실패 시 일반 답변으로 graceful degradation)
- 이미지 첨부 미리보기와 Codex CLI 이미지 입력 전달
- assistant 답변 좋음/아쉬움 피드백과 관리자 피드백 조회
- 사용자 본인 비밀번호 변경
- 관리자 사용자 생성 및 활성/비활성 전환
- PDF 텍스트 추출은 로컬 PDF.js(`pdfjs-dist`)를 우선 사용하고, 실패 시 내장 추출기로 graceful fallback

## 실행

```bash
cd poomacy-chat
cp .env.example .env
npm start
```

브라우저에서 `http://localhost:3030`을 열고 첫 관리자 계정을 생성합니다.

Codex CLI는 서버 프로세스에서 실행되므로 서버 계정에 `codex login` 또는 자동화용 인증이 미리 되어 있어야 합니다.

## 확인

```bash
npm test
```

`npm test`는 Node 구문 검사와 저장소/인증 smoke test를 실행합니다. 실제 모델 응답까지 확인하려면 로그인 후 브라우저에서 메시지를 보내거나 `POST /api/conversations/:id/messages`를 호출하세요.

자동 문맥 수집용 보조 엔드포인트는 다음과 같습니다. 기본 대화 기능은 이 엔드포인트나 외부 검색 성공에 의존하지 않습니다.

- `GET /api/tools`: 토픽 목록과 도구 카탈로그
- `GET /api/tools/guidance?topic=web_development|web_planning`
- `GET /api/tools/guidance-pack?topic=...&includeDocs=1&maxDocs=2`
- `POST /api/tools/search`
- `POST /api/tools/fetch-page`
- `GET /api/company-documents`: 등록된 회사 문서 목록
- `POST /api/company-documents`: 회사 문서 업로드(관리자)
- `GET /api/company-documents/search?q=...`: 회사 문서 로컬 검색
- `DELETE /api/company-documents/:id`: 회사 문서 삭제(관리자)
- `POST /api/conversations/:id/messages/:messageId/artifact`: 답변을 `markdown` 또는 `html` 파일 콘텐츠로 변환

## 설정

`.env.example`의 값을 기준으로 환경 변수를 지정할 수 있습니다.

- `PORT`: 서버 포트
- `HOST`: 기본 `127.0.0.1`
- `SESSION_SECRET`: 로그인 쿠키 서명용 긴 랜덤 문자열
- `BOOTSTRAP_TOKEN`: 첫 관리자 생성 보호용 토큰. 운영에서 터널/프록시를 먼저 열 수 있다면 설정 권장
- `COOKIE_SECURE`: `1`이면 세션 쿠키에 항상 `Secure` 적용. HTTPS 프록시 뒤 운영 시 설정 권장
- `MAX_USERS`: 기본 25
- `DATA_DIR`: 사용자, 세션, 대화 JSON 저장 위치
- `CODEX_BIN`: Codex 실행 파일
- `CODEX_MODEL`: 사용할 Codex 모델, 비워두면 CLI 기본값
- `CODEX_MODEL_PRESETS`: 채팅 composer 모델 선택 프리셋. 예: `기본=,빠른=gpt-5-mini,고품질=gpt-5`
- `CODEX_CWD`: Codex가 읽을 작업 디렉터리
- `CODEX_SANDBOX`: 기본 `read-only`
- `CODEX_APPROVAL_POLICY`: 기본 `never`
- `CODEX_TIMEOUT_MS`: 응답 타임아웃
- `CODEX_MAX_CONCURRENT`: 동시에 실행할 Codex turn 수
- `CODEX_SYSTEM_PROMPT`: 회사 챗봇 기본 지시문
- `MAX_ATTACHMENTS`: 메시지당 첨부 파일 수, 기본 5
- `MAX_ATTACHMENT_CHARS`: 파일당 최대 문자 수, 기본 12000
- `MAX_TOTAL_ATTACHMENT_CHARS`: 메시지당 전체 첨부 문자 수, 기본 40000
- `MAX_DOCUMENT_ATTACHMENT_BYTES`: PDF/XLSX 원본 파일 최대 바이트, 기본 4194304
- `MAX_EXTRACTED_DOCUMENT_BYTES`: PDF/XLSX 압축 해제 후 최대 처리 바이트, 기본 33554432
- `MAX_COMPANY_DOCUMENT_BYTES`: 회사 문서함 업로드 파일 최대 바이트, 기본 10485760
- `MAX_COMPANY_DOCUMENT_CHARS`: 회사 문서함에 색인할 문서별 최대 문자 수, 기본 250000
- `MAX_COMPANY_DOCUMENT_UPLOAD_BODY_BYTES`: 회사 문서 업로드 JSON 요청 최대 바이트, 기본 `MAX_COMPANY_DOCUMENT_BYTES * 2`
- `COMPANY_DOC_CONTEXT_LIMIT`: 질문당 자동 참고할 회사 문서 조각 최대 개수, 기본 40
- `COMPANY_DOC_CONTEXT_CHUNKS_PER_DOC`: 문서별 자동 참고 조각 최대 개수, 기본 `COMPANY_DOC_CONTEXT_LIMIT`
- `COMPANY_DOC_CONTEXT_CHUNK_CHARS`: 회사 문서 검색용 기본 조각 크기, 기본 700
- `COMPANY_DOC_CONTEXT_SNIPPET_CHARS`: Codex에 전달할 회사 문서 조각 길이, 기본 850
- `COMPANY_DOC_CONTEXT_MIN_SCORE`: 회사 문서 자동 참고 최소 하이브리드 검색 점수, 기본 1.5
- `WEB_SEARCH_PROVIDER`: 검색 엔진, 기본 `duckduckgo-json`
- `WEB_SEARCH_MAX_RESULTS`: 검색 결과 최대 개수, 기본 6
- `WEB_SEARCH_TIMEOUT_MS`: 웹 검색/요약 요청 타임아웃, 기본 10000
- `WEB_SEARCH_MAX_REDIRECTS`: 웹 검색 요청 리디렉션 허용 횟수, 기본 4
- `WEB_TOOL_FETCH_MAX_BYTES`: 웹 문서 요약 최대 바이트, 기본 140000
- `WEB_TOOL_ALLOWED_PORTS`: 웹 문서 fetch 허용 포트, 기본 `80,443`
- `WEB_TOOL_ALLOWED_HOSTS`: 사설망 fetch가 필요한 경우 명시적으로 허용할 호스트/도메인 목록
- `WEB_TOOL_ALLOW_PRIVATE_HOSTS`: `true`이면 사설망 URL fetch 차단을 해제. 기본 `false`
- `MAX_IMAGE_ATTACHMENT_CHARS`: 이미지 첨부 시 저장/전달 가능한 문자열 제한, 기본 3145728
- `WEB_TOOL_GUIDE_DOC_SUMMARY_CHARS`: 도구 문서 요약 최대 길이, 기본 700
- `WEB_TOOL_GUIDE_MAX_DOC_SOURCES`: 가이드 생성 시 도구 당 웹 문서 소스 탐색 최대 개수, 기본 2

## 운영 메모

현재 구현은 MVP입니다. 25명 파일럿에는 충분하지만, 사내 운영 전에는 HTTPS 리버스 프록시, 강한 세션 시크릿, 백업, 감사 로그, 계정 정책을 붙이는 것이 맞습니다.

운영에서 첫 관리자 계정을 만들 때 외부 터널/프록시를 먼저 공개해야 한다면 `BOOTSTRAP_TOKEN`을 설정하고 초기화 요청에 같은 토큰을 포함하세요. `DATA_DIR`에는 비밀번호 해시, 세션, 대화, 회사 문서가 저장되므로 서비스 사용자만 읽을 수 있도록 디렉터리는 `700`, JSON 파일은 `600` 권한으로 유지해야 합니다. 앱은 시작 시 이를 best-effort로 보정합니다.

웹 검색/페이지 요약 도구는 기본적으로 사설망, 로컬호스트, 메타데이터 주소와 80/443 외 포트를 차단합니다. 사내 문서 서버를 꼭 fetch해야 하는 경우에만 `WEB_TOOL_ALLOWED_HOSTS`에 호스트를 명시하세요.

배포 절차는 장비별 문서를 참고하세요.

- Ubuntu/N100: [docs/n100-ubuntu-deploy.md](docs/n100-ubuntu-deploy.md)
- macOS 사내 서버: [docs/macos-deploy.md](docs/macos-deploy.md)

회사 문서함은 업로드 시 문서 타입에 맞춰 색인합니다. 규정/Markdown/일반 문서는 제목, 조항, 문단 단위로 나누고, CSV/XLSX/표 형태 자료는 행(row) 단위 레코드로 저장합니다. 검색은 정확 일치, 키워드 점수, 로컬 n-gram 벡터 유사도, 표 필드 매칭을 합산합니다. 별도 벡터DB나 AI 모델 API가 없어도 기본 검색은 동작하며, 향후 Qdrant/LanceDB 같은 전용 벡터 저장소를 선택 기능으로 붙일 수 있는 구조입니다.

PDF 회사 문서는 PDF.js(`pdfjs-dist`)로 한글/다국어 CMap 기반 텍스트 추출을 먼저 시도하고, 실패하면 내장 추출기로 fallback합니다. 그래도 텍스트가 깨지거나 스캔 이미지뿐인 PDF는 저장/검색 품질 검사를 통과하지 못할 수 있습니다. 스캔본은 OCR 처리된 PDF가 필요합니다.

`NODE_ENV=production`에서는 `SESSION_SECRET`이 없으면 서버가 시작되지 않습니다. 아래처럼 충분히 긴 랜덤 값을 `.env`에 넣으세요.

```bash
openssl rand -hex 32
```

Codex CLI는 일반 LLM 서빙 API가 아니라 개발 에이전트 CLI입니다. 이 MVP는 메시지마다 `codex exec` 프로세스를 띄우지 않고, 서버당 하나의 `codex app-server` 프로세스를 재사용합니다.
