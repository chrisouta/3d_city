//go:build !windows

package main

import (
	"fmt"
	"os"
)

// Elsewhere the program only serves the model, which is enough to test it.
func show(url string, _ bool) { fmt.Println(url); select {} }

func fail(text string, err error) { fmt.Fprintln(os.Stderr, text, err); os.Exit(1) }
