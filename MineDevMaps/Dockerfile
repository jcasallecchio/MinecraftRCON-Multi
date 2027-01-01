FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl libicu72 libfontconfig1 fonts-dejavu-core libgssapi-krb5-2 libpng16-16 libgl1 libx11-6 && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL --retry 3 'https://unmined.net/download/unmined-cli-linux-x64-dev/?tmstv=1796423702' -o /tmp/cli.tar.gz && echo '2e557e28bc507acc0c0327f676f243f18133dc05e5840ba3fd9317ffb76234b2  /tmp/cli.tar.gz' | sha256sum -c - && mkdir /opt/unmined && tar xzf /tmp/cli.tar.gz --strip-components=1 -C /opt/unmined && chmod +x /opt/unmined/unmined-cli && rm /tmp/cli.tar.gz
ENV DOTNET_PROCESSOR_COUNT=2 DOTNET_GCConserveMemory=7
COPY maps.py map_queue.py map_schedule.py /opt/
CMD ["python3","-u","/opt/maps.py"]
