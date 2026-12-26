FROM golang:1.26-alpine AS source
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .

FROM source AS test
CMD ["go", "test", "./..."]

FROM source AS build
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /centurymall .

FROM alpine:3.23 AS final
RUN adduser -S app
USER app
COPY --from=build /centurymall /centurymall
EXPOSE 8000
CMD ["/centurymall"]
