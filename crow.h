#pragma once

#include <string>
#include <vector>
#include <map>
#include <unordered_map>
#include <functional>
#include <thread>
#include <mutex>
#include <atomic>
#include <sstream>
#include <algorithm>
#include <cctype>
#include <cstring>
#include <iostream>
#include <sys/types.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <unistd.h>

namespace crow {

enum class HTTPMethod {
    GET = 0,
    POST,
    PUT,
    DELETE,
    OPTIONS,
    PATCH
};

struct ci_less {
    bool operator()(const std::string& a, const std::string& b) const {
        return std::lexicographical_compare(
            a.begin(), a.end(), b.begin(), b.end(),
            [](unsigned char x, unsigned char y) { return std::tolower(x) < std::tolower(y); }
        );
    }
};

struct request {
    HTTPMethod method = HTTPMethod::GET;
    std::string url;
    std::string body;
    std::map<std::string, std::string, ci_less> headers;
};

struct response {
    int code = 200;
    std::string body;
    std::map<std::string, std::string, ci_less> headers;

    response() = default;
    explicit response(std::string b) : code(200), body(std::move(b)) {}
    response(int c, std::string b) : code(c), body(std::move(b)) {}

    void add_header(const std::string& key, const std::string& value) {
        headers[key] = value;
    }
};

namespace json {

struct wvalue {
    std::string raw_json;
    wvalue() : raw_json("{}") {}
    explicit wvalue(std::string j) : raw_json(std::move(j)) {}
    std::string dump() const { return raw_json; }
};

} // namespace json

class SimpleApp {
public:
    using Handler = std::function<response(const request&)>;

    SimpleApp& port(uint16_t p) {
        port_ = p;
        return *this;
    }

    SimpleApp& multithreaded() {
        multithreaded_ = true;
        return *this;
    }

    class RouteBuilder {
    public:
        RouteBuilder(SimpleApp& app, std::string path)
            : app_(app), path_(std::move(path)) {}

        template <typename Fn>
        void operator()(Fn&& fn) {
            app_.register_route(path_, HTTPMethod::GET, std::forward<Fn>(fn));
        }

        template <typename Fn>
        RouteBuilder& methods(HTTPMethod m) {
            method_ = m;
            return *this;
        }

        template <typename Fn>
        void register_handler(Fn&& fn) {
            app_.register_route(path_, method_, std::forward<Fn>(fn));
        }

    private:
        SimpleApp& app_;
        std::string path_;
        HTTPMethod method_ = HTTPMethod::GET;
    };

    RouteBuilder route_dynamic(const std::string& path) {
        return RouteBuilder(*this, path);
    }

    template <typename Fn>
    void register_route(const std::string& path, HTTPMethod method, Fn&& fn) {
        std::lock_guard<std::mutex> lock(routes_mutex_);
        routes_[method][path] = [fn = std::forward<Fn>(fn)](const request& req) -> response {
            using RetT = decltype(fn(req));
            if constexpr (std::is_same_v<std::decay_t<RetT>, response>) {
                return fn(req);
            } else if constexpr (std::is_same_v<std::decay_t<RetT>, json::wvalue>) {
                response r(200, fn(req).dump());
                r.add_header("Content-Type", "application/json; charset=utf-8");
                return r;
            } else {
                return response(200, std::string(fn(req)));
            }
        };
    }

    void run() {
        int server_fd = ::socket(AF_INET, SOCK_STREAM, 0);
        if (server_fd < 0) {
            std::cerr << "Failed to create socket\n";
            return;
        }

        int opt = 1;
        ::setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

        sockaddr_in addr{};
        addr.sin_family = AF_INET;
        addr.sin_addr.s_addr = INADDR_ANY;
        addr.sin_port = htons(port_);

        if (::bind(server_fd, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0) {
            std::cerr << "Failed to bind port " << port_ << "\n";
            ::close(server_fd);
            return;
        }

        if (::listen(server_fd, 64) < 0) {
            std::cerr << "Failed to listen on socket\n";
            ::close(server_fd);
            return;
        }

        std::cout << "Server running on http://0.0.0.0:" << port_ << "\n";

        while (true) {
            sockaddr_in client_addr{};
            socklen_t client_len = sizeof(client_addr);
            int client_fd = ::accept(server_fd, reinterpret_cast<sockaddr*>(&client_addr), &client_len);
            if (client_fd < 0) continue;

            if (multithreaded_) {
                std::thread([this, client_fd]() { handle_client(client_fd); }).detach();
            } else {
                handle_client(client_fd);
            }
        }
    }

private:
    uint16_t port_ = 8080;
    bool multithreaded_ = false;
    std::mutex routes_mutex_;
    std::unordered_map<int, std::unordered_map<std::string, Handler>> routes_map_;
    std::map<HTTPMethod, std::map<std::string, Handler>> routes_;

    static std::string trim(const std::string& s) {
        size_t start = 0;
        while (start < s.size() && (s[start] == ' ' || s[start] == '\r' || s[start] == '\t')) ++start;
        size_t end = s.size();
        while (end > start && (s[end - 1] == ' ' || s[end - 1] == '\r' || s[end - 1] == '\t')) --end;
        return s.substr(start, end - start);
    }

    static HTTPMethod parse_method(const std::string& m) {
        if (m == "POST") return HTTPMethod::POST;
        if (m == "PUT") return HTTPMethod::PUT;
        if (m == "DELETE") return HTTPMethod::DELETE;
        if (m == "OPTIONS") return HTTPMethod::OPTIONS;
        if (m == "PATCH") return HTTPMethod::PATCH;
        return HTTPMethod::GET;
    }

    static std::string status_text(int code) {
        switch (code) {
            case 200: return "OK";
            case 201: return "Created";
            case 204: return "No Content";
            case 400: return "Bad Request";
            case 403: return "Forbidden";
            case 404: return "Not Found";
            case 409: return "Conflict";
            case 500: return "Internal Server Error";
            default: return "OK";
        }
    }

    void handle_client(int client_fd) {
        std::string raw;
        char buf[4096];
        size_t content_length = 0;
        size_t header_end = std::string::npos;

        while (true) {
            ssize_t n = ::recv(client_fd, buf, sizeof(buf), 0);
            if (n <= 0) break;
            raw.append(buf, static_cast<size_t>(n));

            if (header_end == std::string::npos) {
                header_end = raw.find("\r\n\r\n");
                if (header_end != std::string::npos) {
                    std::string head_part = raw.substr(0, header_end);
                    std::istringstream hss(head_part);
                    std::string line;
                    while (std::getline(hss, line)) {
                        auto colon = line.find(':');
                        if (colon != std::string::npos) {
                            std::string k = trim(line.substr(0, colon));
                            std::string v = trim(line.substr(colon + 1));
                            std::string lk = k;
                            for (char& c : lk) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
                            if (lk == "content-length") {
                                try { content_length = static_cast<size_t>(std::stoull(v)); } catch (...) {}
                            }
                        }
                    }
                }
            }

            if (header_end != std::string::npos) {
                size_t body_start = header_end + 4;
                if (raw.size() >= body_start + content_length) break;
            }
            if (raw.size() > 1024 * 1024) break;
        }

        request req;
        if (header_end != std::string::npos) {
            std::string head_part = raw.substr(0, header_end);
            std::istringstream iss(head_part);
            std::string req_line;
            if (std::getline(iss, req_line)) {
                std::istringstream rls(req_line);
                std::string method_str, target;
                rls >> method_str >> target;
                req.method = parse_method(method_str);
                auto qpos = target.find('?');
                req.url = (qpos == std::string::npos) ? target : target.substr(0, qpos);
            }

            std::string hline;
            while (std::getline(iss, hline)) {
                auto colon = hline.find(':');
                if (colon != std::string::npos) {
                    req.headers[trim(hline.substr(0, colon))] = trim(hline.substr(colon + 1));
                }
            }

            size_t body_start = header_end + 4;
            if (raw.size() > body_start) {
                req.body = raw.substr(body_start, std::min(content_length, raw.size() - body_start));
                if (content_length == 0) req.body = raw.substr(body_start);
            }
        }

        response res(404, "Not Found");
        if (req.method == HTTPMethod::OPTIONS) {
            res = response(204, "");
        } else {
            std::lock_guard<std::mutex> lock(routes_mutex_);
            auto mit = routes_.find(req.method);
            if (mit != routes_.end()) {
                auto rit = mit->second.find(req.url);
                if (rit != mit->second.end()) {
                    res = rit->second(req);
                }
            }
        }

        res.add_header("Access-Control-Allow-Origin", "*");
        res.add_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.add_header("Access-Control-Allow-Headers", "Content-Type");
        res.add_header("Connection", "close");
        if (res.headers.find("Content-Type") == res.headers.end()) {
            res.add_header("Content-Type", "text/plain; charset=utf-8");
        }
        res.add_header("Content-Length", std::to_string(res.body.size()));

        std::ostringstream out;
        out << "HTTP/1.1 " << res.code << " " << status_text(res.code) << "\r\n";
        for (const auto& [k, v] : res.headers) {
            out << k << ": " << v << "\r\n";
        }
        out << "\r\n" << res.body;

        std::string payload = out.str();
        size_t sent = 0;
        while (sent < payload.size()) {
            ssize_t n = ::send(client_fd, payload.data() + sent, payload.size() - sent, 0);
            if (n <= 0) break;
            sent += static_cast<size_t>(n);
        }

        ::close(client_fd);
    }
};

} // namespace crow

#define CROW_ROUTE(app, url) app.route_dynamic(url).register_handler
