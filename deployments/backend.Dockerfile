FROM golang:1.25-alpine AS build
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY src ./src
RUN CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /omonbank ./src/cmd/omonbank

FROM alpine:3.23
RUN adduser -D -H -u 10001 omon
COPY --from=build /omonbank /usr/local/bin/omonbank
USER omon
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --start-interval=1s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["omonbank"]
