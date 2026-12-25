package main

import (
	"log"
	"net/url"
	"os"
	"path/filepath"
	"runtime"

	webview2 "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

const title = "Weifang in 3D"

var (
	user32       = windows.NewLazySystemDLL("user32.dll")
	setWindowPos = user32.NewProc("SetWindowPos")
	setStyle     = user32.NewProc("SetWindowLongPtrW")
	showWindow   = user32.NewProc("ShowWindow")
	isZoomed     = user32.NewProc("IsZoomed")
)

const (
	windowed   = 0x10CF0000 // visible, with a title bar and borders
	borderless = 0x90000000 // visible, nothing round it
	swMaximize = 3
	swRestore  = 9
)

func init() { runtime.LockOSThread() } // a window belongs to the thread that made it

func message(text string, icon uint32) {
	t, _ := windows.UTF16PtrFromString(text)
	c, _ := windows.UTF16PtrFromString(title)
	windows.MessageBox(0, t, c, icon)
}

func fail(text string, err error) {
	message(text+"\n\n"+err.Error(), windows.MB_ICONERROR)
	os.Exit(1)
}

// openOutside hands a web link to the default browser.
func openOutside(link string) error {
	u, err := url.Parse(link)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") {
		return nil
	}
	verb, _ := windows.UTF16PtrFromString("open")
	target, err := windows.UTF16PtrFromString(u.String())
	if err != nil {
		return err
	}
	return windows.ShellExecute(0, verb, target, nil, nil, windows.SW_SHOWNORMAL)
}

func inBrowser(address string) {
	if err := openOutside(address); err != nil {
		fail("No web browser could be opened.", err)
	}
	message("The model is open in your web browser.\n\nKeep this message open while you look around. Press OK to stop.", windows.MB_ICONINFORMATION)
}

// Links open in the normal browser, and F11 fills the screen.
const script = `
addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (a && a.origin !== location.origin) { e.preventDefault(); openOutside(a.href); } }, true);
addEventListener('keydown', e => { if (e.key === 'F11') { e.preventDefault(); if (!e.repeat) fullScreen(); } }, true);`

func show(address string, browser bool) {
	dir := filepath.Join(os.Getenv("LOCALAPPDATA"), "Weifang3D")
	if err := os.MkdirAll(dir, 0o700); err == nil {
		if f, err := os.Create(filepath.Join(dir, "log.txt")); err == nil {
			log.SetOutput(f)
		}
	}
	version, err := webviewloader.GetInstalledVersion()
	log.Printf("WebView2 %q, error %v, address %s", version, err, address)
	if browser || err != nil || version == "" {
		inBrowser(address)
		return
	}
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		DataPath: dir, AutoFocus: true,
		WindowOptions: webview2.WindowOptions{Title: title, Width: 1280, Height: 800, IconId: 1, Center: true},
	})
	if w == nil {
		inBrowser(address)
		return
	}
	hwnd := uintptr(w.Window())
	full, zoomed := false, uintptr(0)
	w.Bind("openOutside", openOutside)
	w.Bind("fullScreen", func() {
		w.Dispatch(func() {
			style, next := uintptr(windowed), uintptr(swRestore)
			if full = !full; full {
				zoomed, _, _ = isZoomed.Call(hwnd)
				style, next = borderless, swMaximize
			} else if zoomed != 0 {
				next = swMaximize
			}
			showWindow.Call(hwnd, swRestore)
			index := -16 // GWL_STYLE
			setStyle.Call(hwnd, uintptr(index), style)
			setWindowPos.Call(hwnd, 0, 0, 0, 0, 0, 0x37) // keep place and size, redraw the frame
			showWindow.Call(hwnd, next)
		})
	})
	w.Init(script)
	w.SetSize(480, 420, webview2.HintMin)
	showWindow.Call(hwnd, swMaximize)
	w.Navigate(address)
	w.Run()
}
