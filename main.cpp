#include "crow.h"
#include "json.hpp"
#include <fstream>
#include <sstream>
#include <mutex>
#include <random>
#include <algorithm>
#include <chrono>
#include <vector>
#include <string>

using json = nlohmann::json;

static const std::string DB_FILE = "db.json";
static const std::vector<std::string> DEV_EMAILS = {
    "ahmedmamdouh333388@gmail.com",
    "homooszizo@gmail.com"
};

std::mutex db_mutex;

long long now_ms() {
    using namespace std::chrono;
    return duration_cast<milliseconds>(system_clock::now().time_since_epoch()).count();
}

std::string to_lower(std::string s) {
    std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) { return std::tolower(c); });
    return s;
}

bool is_dev_email(const std::string& email) {
    std::string e = to_lower(email);
    return std::find(DEV_EMAILS.begin(), DEV_EMAILS.end(), e) != DEV_EMAILS.end();
}

std::string generate_handle() {
    static const char chars[] = "abcdefghijklmnopqrstuvwxyz0123456789";
    static std::mt19937 rng(std::random_device{}());
    std::uniform_int_distribution<size_t> dist(0, sizeof(chars) - 2);
    std::string suffix;
    for (int i = 0; i < 5; ++i) suffix += chars[dist(rng)];
    return "Thana-" + suffix;
}

std::string read_file(const std::string& path) {
    std::ifstream in(path, std::ios::in | std::ios::binary);
    if (!in) return "";
    std::ostringstream ss;
    ss << in.rdbuf();
    return ss.str();
}

json default_db() {
    return {
        {"config", {
            {"maintenanceMode", true},
            {"maintenanceMessage", ""}
        }},
        {"users", json::object()},
        {"announcements", json::array()}
    };
}

json load_db() {
    std::ifstream in(DB_FILE);
    if (!in) {
        json d = default_db();
        std::ofstream out(DB_FILE);
        out << d.dump(2);
        return d;
    }
    try {
        json d;
        in >> d;
        if (!d.contains("config")) d["config"] = default_db()["config"];
        if (!d.contains("users")) d["users"] = json::object();
        if (!d.contains("announcements")) d["announcements"] = json::array();
        return d;
    } catch (...) {
        return default_db();
    }
}

void save_db(const json& d) {
    std::ofstream out(DB_FILE);
    out << d.dump(2);
}

bool handle_taken(const json& db, const std::string& handle, const std::string& exclude_uid = "") {
    for (auto& [uid, u] : db["users"].items()) {
        if (uid == exclude_uid) continue;
        if (u.value("username", "") == handle) return true;
    }
    return false;
}

std::string unique_handle(const json& db, const std::string& exclude_uid = "") {
    for (int i = 0; i < 15; ++i) {
        std::string h = generate_handle();
        if (!handle_taken(db, h, exclude_uid)) return h;
    }
    return "Thana-" + std::to_string(now_ms() % 100000);
}

bool is_staff(const json& db, const std::string& uid, const std::string& email) {
    if (is_dev_email(email)) return true;
    if (!uid.empty() && db["users"].contains(uid)) {
        std::string role = db["users"][uid].value("role", "user");
        return role == "moderator" || role == "developer";
    }
    return false;
}

int main() {
    crow::SimpleApp app;

    CROW_ROUTE(app, "/")([]() {
        std::string html = read_file("index.html");
        if (html.empty()) return crow::response(404, "index.html not found");
        crow::response res(html);
        res.add_header("Content-Type", "text/html; charset=utf-8");
        return res;
    });

    CROW_ROUTE(app, "/style.css")([]() {
        std::string css = read_file("style.css");
        if (css.empty()) return crow::response(404, "style.css not found");
        crow::response res(css);
        res.add_header("Content-Type", "text/css; charset=utf-8");
        return res;
    });

    CROW_ROUTE(app, "/app.js")([]() {
        std::string js = read_file("app.js");
        if (js.empty()) return crow::response(404, "app.js not found");
        crow::response res(js);
        res.add_header("Content-Type", "application/javascript; charset=utf-8");
        return res;
    });

    CROW_ROUTE(app, "/api/session").methods(crow::HTTPMethod::POST)([](const crow::request& req) {
        auto body = json::parse(req.body, nullptr, false);
        if (body.is_discarded() || !body.contains("uid")) {
            return crow::response(400, R"({"error":"Invalid payload"})");
        }

        std::lock_guard<std::mutex> lock(db_mutex);
        json db = load_db();

        std::string uid = body["uid"].get<std::string>();
        std::string email = to_lower(body.value("email", ""));
        std::string name = body.value("displayName", "طالبنا العزيز");
        std::string photo = body.value("photoURL", "");
        bool online = body.value("online", true);
        bool dev = is_dev_email(email);

        json user;
        if (db["users"].contains(uid)) {
            user = db["users"][uid];
            user["email"] = email;
            user["displayName"] = name;
            user["photoURL"] = photo;
            user["online"] = online;
            user["lastSeen"] = online ? now_ms() : 0;
            if (dev) user["role"] = "developer";
            std::string h = user.value("username", "");
            if (h.rfind("Thana-", 0) != 0) {
                user["username"] = unique_handle(db, uid);
            }
        } else {
            user = {
                {"uid", uid},
                {"email", email},
                {"displayName", name},
                {"photoURL", photo},
                {"username", unique_handle(db, uid)},
                {"role", dev ? "developer" : "user"},
                {"banned", false},
                {"track", ""},
                {"online", online},
                {"lastSeen", online ? now_ms() : 0},
                {"createdAt", now_ms()}
            };
        }

        db["users"][uid] = user;
        save_db(db);

        long long cutoff = now_ms() - 45000;
        int online_count = 0;
        json users_arr = json::array();
        for (auto& [k, u] : db["users"].items()) {
            users_arr.push_back(u);
            if (u.value("online", false) && u.value("lastSeen", 0LL) >= cutoff) {
                online_count++;
            }
        }

        json out = {
            {"user", user},
            {"config", db["config"]},
            {"announcements", db["announcements"]},
            {"stats", {
                {"online", online_count},
                {"total", static_cast<int>(db["users"].size())}
            }},
            {"users", is_staff(db, uid, email) ? users_arr : json::array()}
        };

        crow::response res(out.dump());
        res.add_header("Content-Type", "application/json; charset=utf-8");
        return res;
    });

    CROW_ROUTE(app, "/api/config").methods(crow::HTTPMethod::POST)([](const crow::request& req) {
        auto body = json::parse(req.body, nullptr, false);
        if (body.is_discarded()) return crow::response(400, R"({"error":"Invalid JSON"})");

        std::lock_guard<std::mutex> lock(db_mutex);
        json db = load_db();
        std::string actor_uid = body.value("actorUid", "");
        std::string actor_email = body.value("actorEmail", "");
        if (!is_staff(db, actor_uid, actor_email)) {
            return crow::response(403, R"({"error":"Forbidden"})");
        }

        if (body.contains("maintenanceMode") && body["maintenanceMode"].is_boolean()) {
            db["config"]["maintenanceMode"] = body["maintenanceMode"].get<bool>();
        }
        if (body.contains("maintenanceMessage") && body["maintenanceMessage"].is_string()) {
            db["config"]["maintenanceMessage"] = body["maintenanceMessage"].get<std::string>();
        }
        save_db(db);

        crow::response res(db["config"].dump());
        res.add_header("Content-Type", "application/json; charset=utf-8");
        return res;
    });

    CROW_ROUTE(app, "/api/users/action").methods(crow::HTTPMethod::POST)([](const crow::request& req) {
        auto body = json::parse(req.body, nullptr, false);
        if (body.is_discarded()) return crow::response(400, R"({"error":"Invalid JSON"})");

        std::lock_guard<std::mutex> lock(db_mutex);
        json db = load_db();

        std::string action = body.value("action", "");
        std::string target_uid = body.value("targetUid", "");
        std::string actor_uid = body.value("actorUid", "");
        std::string actor_email = body.value("actorEmail", "");

        if (action == "delete_self") {
            if (!target_uid.empty() && db["users"].contains(target_uid)) {
                db["users"].erase(target_uid);
                save_db(db);
            }
            return crow::response(200, R"({"ok":true})");
        }

        if (!is_staff(db, actor_uid, actor_email)) {
            return crow::response(403, R"({"error":"Forbidden"})");
        }

        if (action == "set_role_by_handle") {
            std::string handle = to_lower(body.value("handle", ""));
            for (auto& [uid, u] : db["users"].items()) {
                if (to_lower(u.value("username", "")) == handle) {
                    u["role"] = is_dev_email(u.value("email", "")) ? "developer" : "moderator";
                    save_db(db);
                    return crow::response(200, R"({"ok":true})");
                }
            }
            return crow::response(404, R"({"error":"User not found"})");
        }

        if (!db["users"].contains(target_uid)) {
            return crow::response(404, R"({"error":"Target not found"})");
        }

        auto& target = db["users"][target_uid];
        if (action == "ban") {
            if (!is_dev_email(target.value("email", ""))) target["banned"] = true;
        } else if (action == "unban") {
            target["banned"] = false;
        } else if (action == "demote") {
            if (!is_dev_email(target.value("email", ""))) target["role"] = "user";
        } else if (action == "edit_handle") {
            std::string new_h = body.value("username", "");
            if (new_h.rfind("Thana-", 0) != 0) new_h = "Thana-" + new_h;
            if (new_h.size() < 8) return crow::response(400, R"({"error":"Short handle"})");
            if (handle_taken(db, new_h, target_uid)) {
                return crow::response(409, R"({"error":"Handle already taken"})");
            }
            target["username"] = new_h;
        }

        save_db(db);
        return crow::response(200, R"({"ok":true})");
    });

    CROW_ROUTE(app, "/api/announcements").methods(crow::HTTPMethod::POST)([](const crow::request& req) {
        auto body = json::parse(req.body, nullptr, false);
        if (body.is_discarded()) return crow::response(400, R"({"error":"Invalid JSON"})");

        std::lock_guard<std::mutex> lock(db_mutex);
        json db = load_db();
        std::string actor_uid = body.value("actorUid", "");
        std::string actor_email = body.value("actorEmail", "");
        if (!is_staff(db, actor_uid, actor_email)) {
            return crow::response(403, R"({"error":"Forbidden"})");
        }

        std::string action = body.value("action", "create");
        auto& arr = db["announcements"];

        if (action == "create") {
            long long ts = now_ms();
            arr.insert(arr.begin(), {
                {"id", std::to_string(ts)},
                {"title", body.value("title", "تنبيه من المطور")},
                {"body", body.value("body", "")},
                {"clientTime", ts}
            });
            if (arr.size() > 20) arr.erase(arr.begin() + 20, arr.end());
        } else if (action == "edit") {
            std::string id = body.value("id", "");
            for (auto& item : arr) {
                if (item.value("id", "") == id) {
                    item["title"] = body.value("title", "تنبيه من المطور");
                    item["body"] = body.value("body", "");
                }
            }
        } else if (action == "delete") {
            std::string id = body.value("id", "");
            json next_arr = json::array();
            for (auto& item : arr) {
                if (item.value("id", "") != id) next_arr.push_back(item);
            }
            arr = next_arr;
        }

        save_db(db);
        crow::response res(arr.dump());
        res.add_header("Content-Type", "application/json; charset=utf-8");
        return res;
    });

    CROW_ROUTE(app, "/api/track").methods(crow::HTTPMethod::POST)([](const crow::request& req) {
        auto body = json::parse(req.body, nullptr, false);
        if (body.is_discarded()) return crow::response(400, R"({"error":"Invalid JSON"})");

        std::lock_guard<std::mutex> lock(db_mutex);
        json db = load_db();
        std::string uid = body.value("uid", "");
        std::string track = body.value("track", "");
        if (!uid.empty() && db["users"].contains(uid)) {
            db["users"][uid]["track"] = track;
            save_db(db);
        }
        return crow::response(200, R"({"ok":true})");
    });

    app.port(8080).multithreaded().run();
}
