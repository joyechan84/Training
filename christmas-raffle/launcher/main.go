// 성탄 선물 추첨 - Windows 실행 파일
//
// 추첨 화면(index.html)을 exe 안에 담고, 이 컴퓨터 안에서만 쓰는 작은 웹 서버
// (127.0.0.1)를 띄운 뒤 Edge/Chrome 앱 창으로 엽니다. 인터넷이 필요 없습니다.
package main

import (
	_ "embed"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sync/atomic"
	"time"
)

//go:embed index.html
var page []byte

// 고정 포트를 써야 브라우저 저장소(설정·결과)가 다음 실행 때도 유지됩니다.
var ports = []int{17825, 17826, 17827, 17828}

func main() {
	ln, port := listen()
	if ln == nil {
		fatal("추첨 프로그램을 시작할 수 없습니다. (사용 가능한 포트가 없음)")
	}
	url := fmt.Sprintf("http://127.0.0.1:%d/", port)

	var lastPing atomic.Int64
	lastPing.Store(time.Now().Unix())

	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" && r.URL.Path != "/index.html" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(page)
	})
	mux.HandleFunc("/__alive", func(w http.ResponseWriter, r *http.Request) {
		lastPing.Store(time.Now().Unix())
		w.WriteHeader(http.StatusNoContent)
	})
	go http.Serve(ln, mux)

	browser := openApp(url)
	if browser != nil {
		// 전용 앱 창이 닫히면 프로그램도 종료
		browser.Wait()
		// 창이 기존 브라우저에 합쳐진 경우를 대비해 신호가 끊길 때까지 기다림
		waitIdle(&lastPing, 20*time.Second)
		return
	}
	// 기본 브라우저로 연 경우: 페이지 신호가 끊기면 종료
	waitIdle(&lastPing, 3*time.Minute)
}

func listen() (net.Listener, int) {
	for _, p := range ports {
		if ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", p)); err == nil {
			return ln, p
		}
		// 이미 실행 중이면 그 창을 다시 엽니다.
		if alreadyRunning(p) {
			openApp(fmt.Sprintf("http://127.0.0.1:%d/", p))
			os.Exit(0)
		}
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, 0
	}
	return ln, ln.Addr().(*net.TCPAddr).Port
}

func alreadyRunning(port int) bool {
	c := http.Client{Timeout: time.Second}
	resp, err := c.Get(fmt.Sprintf("http://127.0.0.1:%d/__alive", port))
	if err != nil {
		return false
	}
	resp.Body.Close()
	return resp.StatusCode == http.StatusNoContent
}

func waitIdle(last *atomic.Int64, limit time.Duration) {
	for {
		time.Sleep(2 * time.Second)
		if time.Since(time.Unix(last.Load(), 0)) > limit {
			return
		}
	}
}

// Edge 또는 Chrome을 주소창 없는 "앱 창"으로 엽니다.
func openApp(url string) *exec.Cmd {
	if runtime.GOOS != "windows" {
		for _, b := range []string{"microsoft-edge", "google-chrome", "chromium", "chromium-browser"} {
			if p, err := exec.LookPath(b); err == nil {
				cmd := exec.Command(p, "--app="+url, "--start-maximized", "--autoplay-policy=no-user-gesture-required")
				if cmd.Start() == nil {
					return cmd
				}
			}
		}
		exec.Command("xdg-open", url).Start()
		return nil
	}

	pf := os.Getenv("ProgramFiles")
	pf86 := os.Getenv("ProgramFiles(x86)")
	local := os.Getenv("LOCALAPPDATA")
	candidates := []string{
		filepath.Join(pf86, `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(pf, `Microsoft\Edge\Application\msedge.exe`),
		filepath.Join(pf, `Google\Chrome\Application\chrome.exe`),
		filepath.Join(pf86, `Google\Chrome\Application\chrome.exe`),
		filepath.Join(local, `Google\Chrome\Application\chrome.exe`),
	}
	profile := filepath.Join(local, "ChristmasRaffle", "browser")
	os.MkdirAll(profile, 0o755)
	for _, c := range candidates {
		if _, err := os.Stat(c); err != nil {
			continue
		}
		cmd := exec.Command(c,
			"--app="+url,
			"--user-data-dir="+profile,
			"--start-maximized",
			"--no-first-run",
			"--no-default-browser-check",
			"--autoplay-policy=no-user-gesture-required",
			"--disable-features=Translate",
		)
		if cmd.Start() == nil {
			return cmd
		}
	}
	// 마지막 방법: 기본 브라우저
	exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	return nil
}
