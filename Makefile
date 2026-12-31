SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c
APP := dist/bloodyagent.app
BIN := $(APP)/Contents/MacOS
SUPPORT := $(HOME)/Library/Application Support/bloodyagent
HEX_APP ?= $(SUPPORT)/Hex.app
HEX_HASH := 4b2f10ec1889980efdcc751d1ce757d49f6ae8c78fc1b8d95b8c6e267f242ad7
MODEL := parakeet-unified-en-0.6b-Q8_0.gguf
MODEL_HASH := 4b50b6dd862bf6e346929aaf4f5eaacec003bfa3f56462d6c874b41ef2f38795
IDENTITY ?= -
.PHONY: all build check test bench setup hex speech bundle sign clean
all: build

build:
	mkdir -p $(BIN)
	cp Info.plist $(APP)/Contents/
	blood build --release -o $(BIN)/bloodyagent
	for part in voice desktop vision; do (cd "$$part" && blood build --release -o "../$(BIN)/bag$$part") || exit 1; done
	$(MAKE) sign

sign:
	for exe in $(BIN)/bag*; do codesign --force --sign "$(IDENTITY)" "$$exe" || exit 1; done
	codesign --force --sign "$(IDENTITY)" $(APP)
	codesign --verify --deep --strict $(APP)

check:
	for part in . voice desktop vision; do (cd "$$part" && blood check && blood lint) || exit 1; done

test:
	for part in . voice desktop vision; do (cd "$$part" && blood test) || exit 1; done

bench:
	blood run --release -- bench

setup: hex speech

# The private copy never replaces /Applications/Hex.app (which may be Hex 3).
hex:
	@set -eu; if [ -x "/Applications/Hex.app/Contents/MacOS/blood-hex" ] || [ -x "$(HEX_APP)/Contents/MacOS/blood-hex" ]; then exit 0; fi; \
	mkdir -p "$(SUPPORT)"; tmp=$$(mktemp -d "$(SUPPORT)/hex.XXXXXXXX"); trap 'rm -rf "$$tmp"' EXIT; \
	curl -q -fsSL --proto '=https' --proto-redir '=https' "https://anoma.ly/release/hex/files/$(HEX_HASH)/Hex.zip" -o "$$tmp/Hex.zip"; \
	echo "$(HEX_HASH)  $$tmp/Hex.zip" | shasum -a 256 -c -; \
	ditto -x -k "$$tmp/Hex.zip" "$$tmp"; codesign --verify --deep --strict "$$tmp/Hex.app"; \
	test ! -e "$(SUPPORT)/Hex.app"; mv "$$tmp/Hex.app" "$(SUPPORT)/Hex.app"

speech:
	@set -eu; dest="$(SUPPORT)/models/$(MODEL)"; \
	for f in "$$dest" "$(HOME)/Library/Application Support/hex/models/$(MODEL)" "$(HOME)/.blood-hex/models/$(MODEL)"; do if [ -f "$$f" ]; then echo "$(MODEL_HASH)  $$f" | shasum -a 256 -c -; exit 0; fi; done; \
	mkdir -p "$(SUPPORT)/models"; tmp=$$(mktemp "$(SUPPORT)/models/download.XXXXXXXX"); trap 'rm -f "$$tmp"' EXIT; \
	curl -q -fsSL --proto '=https' --proto-redir '=https' "https://huggingface.co/handy-computer/parakeet-unified-en-0.6b-gguf/resolve/7e948f21b7bdbac698d3318db9d350f1096f3b6c/$(MODEL)" -o "$$tmp"; \
	echo "$(MODEL_HASH)  $$tmp" | shasum -a 256 -c -; mv "$$tmp" "$$dest"

bundle: build
	codesign --verify --deep --strict -R='anchor apple generic and identifier "anomaly.hex" and certificate leaf[subject.OU] = "5NZ4Q7NXJ4"' "$(HEX_APP)"
	test -x "$(HEX_APP)/Contents/MacOS/blood-hex"
	mkdir -p $(APP)/Contents/Helpers
	ditto "$(HEX_APP)" $(APP)/Contents/Helpers/Hex.app
	$(MAKE) sign

clean:
	rm -rf $(APP)
