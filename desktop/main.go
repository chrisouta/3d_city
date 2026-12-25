// Weifang in 3D as a Windows app: the whole site is packed inside the program and shown in its own window.
package main

import (
	"archive/zip"
	"bytes"
	_ "embed"
	"flag"
	"io"
	"net"
	"net/http"
	"path"
	"strconv"
	"strings"
)

//go:generate go run ./bundle

//go:embed site.zip
var siteZip []byte

// Windows can hold wrong file types in its registry, so they are fixed here.
var types = map[string]string{
	".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
	".json": "application/json", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
}

func site(z *zip.Reader) http.Handler {
	files := map[string]*zip.File{}
	for _, f := range z.File {
		files["/"+f.Name] = f
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := r.URL.Path
		if name == "/" {
			name = "/index.html"
		}
		f := files[name]
		if f == nil || (r.Method != http.MethodGet && r.Method != http.MethodHead) {
			http.NotFound(w, r)
			return
		}
		body, err := f.Open()
		if err != nil {
			http.Error(w, "cannot read "+name, http.StatusInternalServerError)
			return
		}
		defer body.Close()
		w.Header().Set("Content-Type", types[strings.ToLower(path.Ext(name))])
		w.Header().Set("Content-Length", strconv.FormatUint(f.UncompressedSize64, 10))
		w.Header().Set("Cache-Control", "no-store")
		if r.Method == http.MethodGet {
			io.Copy(w, body)
		}
	})
}

func main() {
	browser := flag.Bool("browser", false, "open in the default browser instead of a window")
	flag.Parse()
	z, err := zip.NewReader(bytes.NewReader(siteZip), int64(len(siteZip)))
	if err != nil {
		fail("The model inside this program is damaged. Please download it again.", err)
	}
	l, err := net.Listen("tcp", "127.0.0.1:0") // this computer only, any free port
	if err != nil {
		fail("The program could not open a local connection.", err)
	}
	go http.Serve(l, site(z))
	show("http://"+l.Addr().String()+"/", *browser)
}
