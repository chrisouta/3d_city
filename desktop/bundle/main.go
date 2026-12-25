// Packs the site, three.js and the fonts it needs into site.zip, so that the app works without internet.
package main

import (
	"archive/zip"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

const (
	cdn    = "https://cdn.jsdelivr.net/npm/three@0.170.0/"
	online = "https://chrisouta.github.io/3d_city/"
	gf     = "https://raw.githubusercontent.com/google/fonts/main/ofl/"
	agent  = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" // Google Fonts sends woff2 only to a modern browser
)

var three = map[string]string{ // file: SHA-256
	"build/three.module.js":                  "ce1fa418de16a19495a9f72495580e3015d7745c296d3ce0485897f902ddedfb",
	"examples/jsm/controls/OrbitControls.js": "80efaadea4f8a636a65fb0bd08bfef62f3d93a0bb94e2e7500f23176c5c07f4e",
	"LICENSE":                                "4c40a1ef62450b857c3b2aaf294936304cd552d965fbcd9d32d4c5bcf4ba4454",
}

func check(err error) {
	if err != nil {
		log.Fatal(err)
	}
}

func get(url string) []byte {
	var last error
	for try := 0; try < 4; try++ {
		time.Sleep(time.Duration(try*try) * time.Second)
		q, err := http.NewRequest("GET", url, nil)
		check(err)
		q.Header.Set("User-Agent", agent)
		r, err := (&http.Client{Timeout: 60 * time.Second}).Do(q)
		if err != nil {
			last = err
			continue
		}
		b, err := io.ReadAll(r.Body)
		r.Body.Close()
		if err == nil && r.StatusCode == 200 {
			return b
		}
		last = fmt.Errorf("%s: %s %v", url, r.Status, err)
	}
	log.Fatal(last)
	return nil
}

// swap replaces text that must be there exactly once, so a change to the site cannot slip through.
func swap(s, old, new string) string {
	if n := strings.Count(s, old); n != 1 {
		log.Fatalf("expected one %q, found %d", old, n)
	}
	return strings.Replace(s, old, new, 1)
}

func main() {
	root := ".."
	out := map[string][]byte{}
	var text strings.Builder
	for _, p := range []string{"index.html", "css/*.css", "js/*.js", "data/*.json"} {
		m, err := filepath.Glob(filepath.Join(root, p))
		check(err)
		for _, f := range m {
			b, err := os.ReadFile(f)
			check(err)
			name, _ := filepath.Rel(root, f)
			out[filepath.ToSlash(name)] = b
			text.Write(b)
		}
	}
	if len(out) < 35 {
		log.Fatalf("only %d site files found", len(out))
	}

	// three.js, checked against known hashes
	for f, want := range three {
		b := get(cdn + f)
		if h := sha256.Sum256(b); hex.EncodeToString(h[:]) != want {
			log.Fatalf("%s is not the expected file", f)
		}
		out["vendor/three/"+f] = b
	}

	// fonts: only the slices that hold a character used somewhere in the site
	used := map[rune]bool{}
	for _, r := range text.String() {
		used[r] = true
	}
	for _, m := range regexp.MustCompile(`\\u([0-9a-fA-F]{4})`).FindAllStringSubmatch(text.String(), -1) {
		n, _ := strconv.ParseInt(m[1], 16, 32)
		used[rune(n)] = true
	}
	html := string(out["index.html"])
	link := regexp.MustCompile(`<link rel="stylesheet" href="(https://fonts\.googleapis\.com/[^"]+)">`).FindStringSubmatch(html)
	if link == nil {
		log.Fatal("no font link in index.html")
	}
	css := string(get(link[1]))
	span := regexp.MustCompile(`U\+([0-9A-Fa-f]+)(?:-([0-9A-Fa-f]+))?`)
	src := regexp.MustCompile(`url\((https://fonts\.gstatic\.com/[^)]+)\)`)
	local, files := map[string]string{}, []string{}
	var sheet strings.Builder
	for _, face := range regexp.MustCompile(`(?s)@font-face \{.*?\}`).FindAllString(css, -1) {
		need := false
		for _, m := range span.FindAllStringSubmatch(face, -1) {
			a, _ := strconv.ParseInt(m[1], 16, 32)
			b := a
			if m[2] != "" {
				b, _ = strconv.ParseInt(m[2], 16, 32)
			}
			for r := range used {
				if int64(r) >= a && int64(r) <= b {
					need = true
					break
				}
			}
		}
		u := src.FindStringSubmatch(face)
		if !need || u == nil {
			continue
		}
		if local[u[1]] == "" {
			local[u[1]] = fmt.Sprintf("%03d.woff2", len(local))
			files = append(files, u[1])
		}
		sheet.WriteString(strings.Replace(face, u[1], local[u[1]], 1) + "\n")
	}
	if len(files) < 20 {
		log.Fatalf("only %d font files found", len(files))
	}
	type got struct {
		name string
		b    []byte
	}
	work, done := make(chan string), make(chan got)
	for i := 0; i < 8; i++ {
		go func() {
			for u := range work {
				done <- got{local[u], get(u)}
			}
		}()
	}
	go func() {
		for _, u := range files {
			work <- u
		}
		close(work)
	}()
	for range files {
		g := <-done
		out["vendor/fonts/"+g.name] = g.b
	}
	out["vendor/fonts/fonts.css"] = []byte(sheet.String())

	// point the page at the packed files; a copied link leads to the public site
	html = swap(html, link[0], `<link rel="stylesheet" href="vendor/fonts/fonts.css">`)
	html = swap(html, "<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n", "")
	html = swap(html, "<link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n", "")
	html = swap(html, cdn+"build/three.module.js", "./vendor/three/build/three.module.js")
	html = swap(html, cdn+"examples/jsm/", "./vendor/three/examples/jsm/")
	out["index.html"] = []byte(html)
	out["js/main.js"] = []byte(swap(string(out["js/main.js"]), "clipboard.writeText(location.href)", "clipboard.writeText('"+online+"' + location.hash)"))

	// licences of everything that is packed in
	var lic strings.Builder
	add := func(name string, b []byte) {
		fmt.Fprintf(&lic, "%s\n%s\n\n%s\n\n\n", name, strings.Repeat("=", len(name)), strings.TrimSpace(strings.ReplaceAll(string(b), "\r\n", "\n")))
	}
	add("Map data", []byte("Map data (c) OpenStreetMap contributors, available under the Open Database License.\nhttps://www.openstreetmap.org/copyright\nhttps://opendatacommons.org/licenses/odbl/1-0/"))
	add("three.js", out["vendor/three/LICENSE"])
	for _, f := range [][2]string{{"Alegreya Sans", "alegreyasans"}, {"Ma Shan Zheng", "mashanzheng"}, {"Noto Serif SC", "notoserifsc"}} {
		add("Font: "+f[0], get(gf+f[1]+"/OFL.txt"))
	}
	for _, m := range [][2]string{{"github.com/jchv/go-webview2", "LICENSE"}, {"github.com/jchv/go-webview2", "webviewloader/sdk/LICENSE.txt"}, {"github.com/jchv/go-winloader", "LICENSE.md"}, {"golang.org/x/sys", "LICENSE"}} {
		dir, err := exec.Command("go", "list", "-m", "-f", "{{.Dir}}", m[0]).Output()
		check(err)
		b, err := os.ReadFile(filepath.Join(strings.TrimSpace(string(dir)), m[1]))
		check(err)
		add(m[0]+" "+m[1], b)
	}
	rootDir, err := exec.Command("go", "env", "GOROOT").Output()
	check(err)
	b, err := os.ReadFile(filepath.Join(strings.TrimSpace(string(rootDir)), "LICENSE"))
	check(err)
	add("Go", b)
	out["licenses.txt"] = []byte(lic.String())
	check(os.WriteFile("LICENSES.txt", out["licenses.txt"], 0o644))

	names := []string{}
	for n := range out {
		names = append(names, n)
	}
	sort.Strings(names)
	f, err := os.Create("site.zip")
	check(err)
	z, size := zip.NewWriter(f), 0
	for _, n := range names {
		method := zip.Deflate
		if strings.HasSuffix(n, ".woff2") {
			method = zip.Store
		}
		w, err := z.CreateHeader(&zip.FileHeader{Name: n, Method: method})
		check(err)
		_, err = w.Write(out[n])
		check(err)
		size += len(out[n])
	}
	check(z.Close())
	check(f.Close())
	i, err := os.Stat("site.zip")
	check(err)
	fmt.Printf("%d files, %d of them fonts, %.1f MB, packed to %.1f MB\n", len(names), len(files), float64(size)/1e6, float64(i.Size())/1e6)
}
