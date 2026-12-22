FROM alpine:3.22
RUN apk add --no-cache coturn miniupnpc python3
COPY server.py /server.py
CMD ["python3","-u","/server.py"]
