FROM debian:trixie-slim AS compiler
ARG TARGETARCH
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl clang build-essential libssl-dev libstdc++6 zlib1g && rm -rf /var/lib/apt/lists/*
RUN set -eu; case "$TARGETARCH" in \
    arm64) arch=arm64; sha=657610f36a2c0b04148a651f2f1308f58ef304e11f2991a4b7e0ad2207db1bce ;; \
    amd64) arch=x86_64; sha=6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b ;; \
    *) exit 1 ;; esac; \
    curl -fsSL --retry 2 "https://github.com/anomalyco/blood/releases/download/v0.0.28/blood-0.0.28-linux-$arch.tar.gz" -o /tmp/blood.tar.gz; \
    echo "$sha  /tmp/blood.tar.gz" | sha256sum -c -; \
    mkdir -p /opt/blood && tar -xzf /tmp/blood.tar.gz -C /opt/blood && rm /tmp/blood.tar.gz
WORKDIR /src
ENV BLOOD_JOBS=2
COPY *.blood ./
COPY vision/src/ vision/src/
RUN /opt/blood/blood check && /opt/blood/blood test && /opt/blood/blood build --release --opt z -o /usr/local/bin/bloody

# Keep the dynamic loader, TLS trust store and exact runtime libraries used
# by the CLI and its HTTP transport. No compiler, shell or package manager.
RUN set -eu; install -d -m 0700 -o 10001 -g 10001 /rootfs/data; \
    mkdir -p /rootfs/tmp; chmod 1777 /rootfs/tmp; \
    for bin in /usr/local/bin/bloody /usr/bin/curl; do \
      cp --parents "$bin" /rootfs; \
      ldd "$bin" | awk '$2 == "=>" && substr($3,1,1)=="/" {print $3} substr($1,1,1)=="/" {print $1}' | \
        xargs -r cp -L --parents -t /rootfs; \
    done; \
    cp --parents /etc/ssl/certs/ca-certificates.crt /etc/nsswitch.conf /rootfs; \
    chroot /rootfs /usr/bin/curl --version; chroot /rootfs /usr/local/bin/bloody --help

FROM scratch
COPY --from=compiler /rootfs/ /
COPY LICENSE NOTICE licenses/SkyCUA-Apache-2.0.txt /usr/share/doc/bloodyagent/
USER 10001:10001
ENV BLOODYAGENT_HOME=/data HOME=/data PATH=/usr/local/bin:/usr/bin
VOLUME /data
ENTRYPOINT ["/usr/local/bin/bloody"]
CMD ["daemon"]
