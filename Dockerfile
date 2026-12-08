FROM gcc:13 AS builder
WORKDIR /app
COPY . .
RUN g++ main.cpp -o thanaweya_server -std=c++17 -pthread

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=builder /app/thanaweya_server .
COPY index.html style.css app.js ./
EXPOSE 8080
CMD ["./thanaweya_server"]
