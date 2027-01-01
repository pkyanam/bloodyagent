SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c
# Keep release builds within a laptop's memory budget even under make -j.
.NOTPARALLEL:
export BLOOD_JOBS ?= 2
APP := .build/release/bloodyagent.app
BIN := $(APP)/Contents/MacOS
NOTCH := $(APP)/Contents/Helpers/Notch.app
SUPPORT := $(HOME)/Library/Application Support/bloodyagent
HEX_APP ?= $(if $(wildcard /Applications/Hex.app/Contents/MacOS/blood-hex),/Applications/Hex.app,$(SUPPORT)/Hex.app)
HEX_HASH := 4b2f10ec1889980efdcc751d1ce757d49f6ae8c78fc1b8d95b8c6e267f242ad7
MODEL := parakeet-unified-en-0.6b-Q8_0.gguf
MODEL_HASH := 4b50b6dd862bf6e346929aaf4f5eaacec003bfa3f56462d6c874b41ef2f38795
IDENTITY ?= -
SIGN_KEY ?= $(HOME)/.ssh/bloodyagent_release_mldsa44
SIGN_NAMESPACE ?= bloodyagent-release
SIGN_MANIFEST ?= dist/MANIFEST
.PHONY: all build check test bench setup hex speech bundle sign sign-manifest clean
all: build

.build/bloodyagent.icns: artwork/bloodyagent.svg
	mkdir -p .build/bloodyagent.iconset
	sips -s format png $< --out .build/icon.png >/dev/null
	@for sz in 16 32 128 256 512; do \
	   sips -Z $$sz .build/icon.png --out ".build/bloodyagent.iconset/icon_$${sz}x$${sz}.png" >/dev/null || exit 1; \
	   sips -Z $$((2*sz)) .build/icon.png --out ".build/bloodyagent.iconset/icon_$${sz}x$${sz}@2x.png" >/dev/null || exit 1; done
	iconutil --convert icns --output $@ .build/bloodyagent.iconset

build: .build/bloodyagent.icns
	rm -rf $(APP)/Contents/Helpers/Hex.app $(APP)/Contents/Resources/models
	rm -f $(BIN)/bagvision
	mkdir -p $(BIN) $(APP)/Contents/Resources
	cp .build/bloodyagent.icns $(APP)/Contents/Resources/
	cp connectors.json $(APP)/Contents/Resources/
	cp Info.plist $(APP)/Contents/
	blood build --release -o $(BIN)/bagcore
	cd ui && blood build --release -o ../$(BIN)/bloodyagent
	for part in voice desktop; do (cd "$$part" && blood build --release -o "../$(BIN)/bag$$part") || exit 1; done
	cd secureform && blood build --release -o "../$(BIN)/secureform"
	mkdir -p $(NOTCH)/Contents/MacOS
	cp notch/Info.plist $(NOTCH)/Contents/
	cd notch && blood build --release -o "../$(NOTCH)/Contents/MacOS/bagnotch"
	$(MAKE) sign

# A hardened app gets silence from the microphone unless it says it needs it, and
# nothing tells the person why. The three that lead to listening say so.
MIC := --entitlements packaging/microphone.entitlements
sign:
	for exe in $(BIN)/bag* $(BIN)/secureform; do \
	  case "$$exe" in */bagvoice) mic="$(MIC)" ;; *) mic= ;; esac; \
	  codesign --force $(SIGN_FLAGS) $$mic --sign "$(IDENTITY)" "$$exe" || exit 1; done
	codesign --force $(SIGN_FLAGS) $(MIC) --sign "$(IDENTITY)" $(NOTCH)
	codesign --force $(SIGN_FLAGS) $(MIC) --sign "$(IDENTITY)" $(APP)
	codesign --verify --deep --strict $(APP)
	$(MAKE) signed-right

# Every program inside is hardened and ours (or Hex's own), and may listen where
# it must. Apple refuses the first mistake; the second one it does not mention.
.PHONY: signed-right
signed-right:
	@set -eu; for exe in $(BIN)/bagvoice $(NOTCH) $(APP); do \
	  codesign -d --entitlements - --xml "$$exe" 2>/dev/null | grep -q audio-input || { echo "$$exe may not use the microphone"; exit 1; }; done; \
	if [ "$(IDENTITY)" != "-" ] && [ -n "$(SIGN_FLAGS)" ]; then for exe in $(BIN)/* $(NOTCH)/Contents/MacOS/*; do \
	  codesign -dv "$$exe" 2>&1 | grep -q 'flags=0x10000(runtime)' || { echo "$$exe is not signed for release"; exit 1; }; done; fi; echo "signed right"

check:
	for part in . voice desktop ui benchmarks secureform secureform/linux mascot mascot_cg mascot_draw design/tone notch design/kit design/studio tests/fake_monid; do (cd "$$part" && blood check && blood lint) || exit 1; done

test:
	(cd tests/fake_monid && blood build -o fake-monid)
	blood build --release -o .build/bloody-test
	@# The root run also tests every package listed in workspace.blood.
	for part in . secureform secureform/linux tests/fake_monid; do (cd "$$part" && BLOODYAGENT_CLI="$(CURDIR)/.build/bloody-test" BLOODYAGENT_TEST_BIN="$(CURDIR)/.build/bloody-test" blood test) || exit 1; done
	bash tests/monid-race.sh

bench:
	blood run --release -- bench

# Linux window bundle (folder, AppImage-style): ./bloodyagent runs the pkg/ui
# window with bundled wgpu-native and fonts. Needs Blood 0.0.30, clang 19+, the
# pkg/ui Linux packages and wgpu-native v29; scripts/linux/vm-provision.sh sets
# those up and scripts/linux/ci.sh drives the whole Boat VM check.
.PHONY: linux linux-arm64 linux-check linux-ci
# `make linux` builds the host architecture; `make linux TARGET=arm64` (or
# `make linux-arm64`) cross-builds the ARM64 bundle after setup-arm64-cross.sh.
linux:
	bash scripts/linux/build-bundle.sh $(if $(TARGET),--target $(TARGET),)

linux-arm64:
	bash scripts/linux/build-bundle.sh --target arm64

linux-check:
	(cd ui && blood check && blood lint && blood test panel)

linux-ci:
	bash scripts/linux/ci.sh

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

# Sign a release manifest with the owner's ssh-mldsa44-ed25519 key. No key is
# created here. Create the key off this Mac (or at least outside the repo),
# keep the private key offline/0600, and publish only the .pub line in
# allowed_signers. See docs/network.md for rotation.
sign-manifest:
	@test -f "$(SIGN_KEY)" || (echo "sign-manifest: no release key at $(SIGN_KEY); see docs/network.md" >&2; exit 1)
	@ssh-keygen -l -f "$(SIGN_KEY)" 2>/dev/null | grep -q "MLDSA44-ED25519" || (echo "sign-manifest: $(SIGN_KEY) is not an ssh-mldsa44-ed25519 key" >&2; exit 1)
	@mkdir -p "$(dir $(SIGN_MANIFEST))"
	@if [ ! -f "$(SIGN_MANIFEST)" ]; then \
	  dir="$$(cd "$(dir $(SIGN_MANIFEST))" && pwd)"; base="$$(basename "$(SIGN_MANIFEST)")"; \
	  (cd "$$dir" && find . -maxdepth 1 -type f ! -name "$$base" ! -name "*.sig" -print | sed 's|^\./||' | LC_ALL=C sort | while IFS= read -r f; do shasum -a 256 "$$f"; done) > "$(SIGN_MANIFEST)"; \
	fi
	ssh-keygen -Y sign -f "$(SIGN_KEY)" -n "$(SIGN_NAMESPACE)" "$(SIGN_MANIFEST)"
	@echo "Signed $(SIGN_MANIFEST) -> $(SIGN_MANIFEST).sig (namespace $(SIGN_NAMESPACE))"

clean:
	rm -rf $(APP)

.PHONY: source
source:
	mkdir -p site
	git archive --prefix=bloodyagent/ --format=zip --output=site/bloodyagent-source.zip HEAD -- . ':(exclude)site'

.PHONY: cli install-cli container
PREFIX ?= $(HOME)/.local
cli:
	mkdir -p dist
	blood build --release --opt z -o dist/bloody

install-cli: cli
	install -d "$(PREFIX)/bin"
	@set -eu; dest="$(PREFIX)/bin/bloody"; \
	if [ -L "$$dest" ] || [ -f "$$dest" ]; then \
	  if cmp -s dist/bloody "$$dest" && [ ! -L "$$dest" ]; then chmod +x "$$dest"; exit 0; fi; \
	  backup=$$(mktemp -d "$(PREFIX)/bin/.bloody-backup.XXXXXXXX"); \
	  mv "$$dest" "$$backup/bloody"; echo "Previous command saved at $$backup/bloody"; \
	fi; test ! -e "$$dest"; install -m 0755 dist/bloody "$$dest"

container:
	docker build -t bloodyagent:local .


DOCS_BLOODY ?= .build/tools/docs-bin/bloody
.PHONY: docs
docs:
	@if [ ! -x "$(DOCS_BLOODY)" ]; then \
	  echo "docs: Bloody 0.3.3 is not at $(DOCS_BLOODY)" >&2; \
	  echo "Install it into .build/tools/docs-bin with:" >&2; \
	  echo "  curl -fsSL https://bloodydocs.com/install.sh | sh -s -- --version 0.3.3 --to .build/tools/docs-bin" >&2; \
	  echo "Or pass DOCS_BLOODY=/path/to/bloody." >&2; exit 1; fi
	cd docs-site && "$(abspath $(DOCS_BLOODY))" build
	bash docs-site/publish.sh docs-site/out site .build/docs-copied.txt

.PHONY: metrics
metrics: cli
	cd benchmarks && mkdir -p .build && blood build --release -o .build/bench
	benchmarks/.build/bench --project "$(CURDIR)" "$(CURDIR)/dist/bloody" >dist/metrics.json

# Distributable Apple Silicon build. Keep the vendor-signed Hex worker intact.
.PHONY: release
release: setup bundle cli
	test "$(IDENTITY)" != "-"
	mkdir -p $(APP)/Contents/Resources/models
	for f in "$(SUPPORT)/models/$(MODEL)" "$(HOME)/Library/Application Support/hex/models/$(MODEL)" "$(HOME)/.blood-hex/models/$(MODEL)"; do \
	  if [ -f "$$f" ]; then cp "$$f" "$(APP)/Contents/Resources/models/$(MODEL)"; break; fi; done
	echo "$(MODEL_HASH)  $(APP)/Contents/Resources/models/$(MODEL)" | shasum -a 256 -c -
	cp LICENSE NOTICE $(APP)/Contents/Resources/
	cp -R licenses $(APP)/Contents/Resources/
	cp licenses/Parakeet-Notice.txt $(APP)/Contents/Resources/models/Notice.txt
	$(MAKE) sign SIGN_FLAGS="--options runtime --timestamp"
	cp dist/bloody dist/bloody-macOS-arm64
	codesign --force --options runtime --timestamp --sign "$(IDENTITY)" dist/bloody-macOS-arm64
	codesign --verify --strict dist/bloody-macOS-arm64
	ditto -c -k --keepParent $(APP) dist/bloodyagent-macOS-arm64.zip
