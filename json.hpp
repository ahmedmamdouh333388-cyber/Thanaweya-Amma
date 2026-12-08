#pragma once

#include <string>
#include <vector>
#include <map>
#include <stdexcept>
#include <cctype>
#include <sstream>
#include <iomanip>
#include <initializer_list>
#include <type_traits>

namespace nlohmann {

class json {
public:
    enum class value_t {
        null,
        object,
        array,
        string,
        boolean,
        number_integer,
        number_float,
        discarded
    };

    using object_t = std::map<std::string, json>;
    using array_t = std::vector<json>;

    json() : type_(value_t::null) {}
    json(std::nullptr_t) : type_(value_t::null) {}
    json(bool b) : type_(value_t::boolean), bool_val_(b) {}
    json(int i) : type_(value_t::number_integer), int_val_(i) {}
    json(long i) : type_(value_t::number_integer), int_val_(i) {}
    json(long long i) : type_(value_t::number_integer), int_val_(i) {}
    json(unsigned long long u) : type_(value_t::number_integer), int_val_(static_cast<long long>(u)) {}
    json(double d) : type_(value_t::number_float), float_val_(d) {}
    json(const char* s) : type_(value_t::string), str_val_(s ? s : "") {}
    json(std::string s) : type_(value_t::string), str_val_(std::move(s)) {}
    json(const array_t& arr) : type_(value_t::array), arr_val_(arr) {}
    json(array_t&& arr) : type_(value_t::array), arr_val_(std::move(arr)) {}
    json(const object_t& obj) : type_(value_t::object), obj_val_(obj) {}
    json(object_t&& obj) : type_(value_t::object), obj_val_(std::move(obj)) {}

    struct kv_item {
        std::string key;
        json val;
        kv_item(const char* k, json v) : key(k ? k : ""), val(std::move(v)) {}
        kv_item(std::string k, json v) : key(std::move(k)), val(std::move(v)) {}
        kv_item(std::initializer_list<json> il) {
            auto it = il.begin();
            if (it != il.end() && it->is_string()) {
                key = it->get<std::string>();
                ++it;
                if (it != il.end()) val = *it;
            }
        }
    };

    json(std::initializer_list<kv_item> init) {
        bool all_pairs = true;
        for (const auto& item : init) {
            if (item.key.empty() && !item.val.is_null()) {
                all_pairs = false;
                break;
            }
        }
        if (init.size() == 0) {
            type_ = value_t::object;
            return;
        }
        if (all_pairs) {
            type_ = value_t::object;
            for (const auto& item : init) {
                obj_val_[item.key] = item.val;
            }
        } else {
            type_ = value_t::array;
            for (const auto& item : init) {
                arr_val_.push_back(item.val);
            }
        }
    }

    static json object() {
        json j;
        j.type_ = value_t::object;
        return j;
    }

    static json array() {
        json j;
        j.type_ = value_t::array;
        return j;
    }

    bool is_null() const { return type_ == value_t::null; }
    bool is_boolean() const { return type_ == value_t::boolean; }
    bool is_number_integer() const { return type_ == value_t::number_integer; }
    bool is_number_float() const { return type_ == value_t::number_float; }
    bool is_number() const { return is_number_integer() || is_number_float(); }
    bool is_string() const { return type_ == value_t::string; }
    bool is_array() const { return type_ == value_t::array; }
    bool is_object() const { return type_ == value_t::object; }
    bool is_discarded() const { return type_ == value_t::discarded; }

    bool contains(const std::string& key) const {
        return type_ == value_t::object && obj_val_.find(key) != obj_val_.end();
    }

    size_t size() const {
        if (type_ == value_t::array) return arr_val_.size();
        if (type_ == value_t::object) return obj_val_.size();
        return 0;
    }

    bool empty() const {
        return size() == 0;
    }

    void push_back(const json& val) {
        if (type_ != value_t::array) type_ = value_t::array;
        arr_val_.push_back(val);
    }

    void erase(const std::string& key) {
        if (type_ == value_t::object) obj_val_.erase(key);
    }

    void erase(array_t::iterator first, array_t::iterator last) {
        if (type_ == value_t::array) arr_val_.erase(first, last);
    }

    array_t::iterator begin() { return arr_val_.begin(); }
    array_t::iterator end() { return arr_val_.end(); }
    array_t::const_iterator begin() const { return arr_val_.begin(); }
    array_t::const_iterator end() const { return arr_val_.end(); }

    struct ObjectView {
        object_t& map;
        object_t::iterator begin() { return map.begin(); }
        object_t::iterator end() { return map.end(); }
    };

    struct ConstObjectView {
        const object_t& map;
        object_t::const_iterator begin() const { return map.begin(); }
        object_t::const_iterator end() const { return map.end(); }
    };

    ObjectView items() {
        if (type_ != value_t::object) type_ = value_t::object;
        return ObjectView{obj_val_};
    }

    ConstObjectView items() const {
        return ConstObjectView{obj_val_};
    }

    json& operator[](const std::string& key) {
        if (type_ != value_t::object) type_ = value_t::object;
        return obj_val_[key];
    }

    const json& operator[](const std::string& key) const {
        static const json null_j;
        if (type_ != value_t::object) return null_j;
        auto it = obj_val_.find(key);
        return (it != obj_val_.end()) ? it->second : null_j;
    }

    json& operator[](size_t idx) {
        return arr_val_.at(idx);
    }

    const json& operator[](size_t idx) const {
        return arr_val_.at(idx);
    }

    template <typename T>
    T get() const {
        if constexpr (std::is_same_v<T, std::string>) {
            return (type_ == value_t::string) ? str_val_ : dump();
        } else if constexpr (std::is_same_v<T, bool>) {
            return (type_ == value_t::boolean) ? bool_val_ : false;
        } else if constexpr (std::is_same_v<T, int>) {
            return (type_ == value_t::number_integer) ? static_cast<int>(int_val_) : 0;
        } else if constexpr (std::is_same_v<T, long long>) {
            return (type_ == value_t::number_integer) ? int_val_ : 0LL;
        } else if constexpr (std::is_same_v<T, double>) {
            return (type_ == value_t::number_float) ? float_val_ : static_cast<double>(int_val_);
        } else {
            return T{};
        }
    }

    template <typename T>
    T value(const std::string& key, const T& default_val) const {
        if (type_ != value_t::object) return default_val;
        auto it = obj_val_.find(key);
        if (it == obj_val_.end() || it->second.is_null()) return default_val;
        if constexpr (std::is_same_v<T, std::string>) {
            if (it->second.is_string()) return it->second.str_val_;
            return default_val;
        } else if constexpr (std::is_same_v<T, bool>) {
            if (it->second.is_boolean()) return it->second.bool_val_;
            return default_val;
        } else if constexpr (std::is_same_v<T, long long>) {
            if (it->second.is_number_integer()) return it->second.int_val_;
            return default_val;
        } else if constexpr (std::is_same_v<T, int>) {
            if (it->second.is_number_integer()) return static_cast<int>(it->second.int_val_);
            return default_val;
        } else {
            return it->second.get<T>();
        }
    }

    std::string dump(int indent = -1) const {
        std::ostringstream oss;
        dump_to(oss, indent, 0);
        return oss.str();
    }

    static json parse(const std::string& text, std::nullptr_t = nullptr, bool allow_exceptions = true) {
        Parser p(text);
        json res = p.parse_value();
        p.skip_ws();
        if (!p.ok() || p.pos_ != text.size()) {
            res.type_ = value_t::discarded;
            if (allow_exceptions) throw std::runtime_error("JSON parse error");
        }
        return res;
    }

    friend std::istream& operator>>(std::istream& in, json& j) {
        std::ostringstream ss;
        ss << in.rdbuf();
        j = parse(ss.str(), nullptr, false);
        return in;
    }

    friend std::ostream& operator<<(std::ostream& out, const json& j) {
        out << j.dump();
        return out;
    }

private:
    value_t type_ = value_t::null;
    bool bool_val_ = false;
    long long int_val_ = 0;
    double float_val_ = 0.0;
    std::string str_val_;
    array_t arr_val_;
    object_t obj_val_;

    static void dump_escaped(std::ostream& oss, const std::string& s) {
        oss << '"';
        for (unsigned char c : s) {
            switch (c) {
                case '"': oss << "\\\""; break;
                case '\\': oss << "\\\\"; break;
                case '\b': oss << "\\b"; break;
                case '\f': oss << "\\f"; break;
                case '\n': oss << "\\n"; break;
                case '\r': oss << "\\r"; break;
                case '\t': oss << "\\t"; break;
                default:
                    if (c < 0x20) {
                        oss << "\\u" << std::hex << std::setw(4) << std::setfill('0') << static_cast<int>(c) << std::dec;
                    } else {
                        oss << static_cast<char>(c);
                    }
            }
        }
        oss << '"';
    }

    void dump_to(std::ostream& oss, int indent, int depth) const {
        switch (type_) {
            case value_t::null:
            case value_t::discarded:
                oss << "null";
                break;
            case value_t::boolean:
                oss << (bool_val_ ? "true" : "false");
                break;
            case value_t::number_integer:
                oss << int_val_;
                break;
            case value_t::number_float:
                oss << float_val_;
                break;
            case value_t::string:
                dump_escaped(oss, str_val_);
                break;
            case value_t::array: {
                if (arr_val_.empty()) { oss << "[]"; break; }
                oss << "[";
                for (size_t i = 0; i < arr_val_.size(); ++i) {
                    if (i > 0) oss << ",";
                    if (indent >= 0) oss << "\n" << std::string(static_cast<size_t>((depth + 1) * indent), ' ');
                    arr_val_[i].dump_to(oss, indent, depth + 1);
                }
                if (indent >= 0) oss << "\n" << std::string(static_cast<size_t>(depth * indent), ' ');
                oss << "]";
                break;
            }
            case value_t::object: {
                if (obj_val_.empty()) { oss << "{}"; break; }
                oss << "{";
                size_t idx = 0;
                for (const auto& [k, v] : obj_val_) {
                    if (idx++ > 0) oss << ",";
                    if (indent >= 0) oss << "\n" << std::string(static_cast<size_t>((depth + 1) * indent), ' ');
                    dump_escaped(oss, k);
                    oss << (indent >= 0 ? ": " : ":");
                    v.dump_to(oss, indent, depth + 1);
                }
                if (indent >= 0) oss << "\n" << std::string(static_cast<size_t>(depth * indent), ' ');
                oss << "}";
                break;
            }
        }
    }

    struct Parser {
        const std::string& src;
        size_t pos_ = 0;
        bool ok_ = true;

        explicit Parser(const std::string& s) : src(s) {}
        bool ok() const { return ok_; }

        void skip_ws() {
            while (pos_ < src.size() && std::isspace(static_cast<unsigned char>(src[pos_]))) ++pos_;
        }

        json parse_value() {
            skip_ws();
            if (pos_ >= src.size()) { ok_ = false; return json(); }
            char c = src[pos_];
            if (c == '{') return parse_object();
            if (c == '[') return parse_array();
            if (c == '"') return json(parse_string());
            if (c == 't') {
                if (src.compare(pos_, 4, "true") == 0) { pos_ += 4; return json(true); }
                ok_ = false; return json();
            }
            if (c == 'f') {
                if (src.compare(pos_, 5, "false") == 0) { pos_ += 5; return json(false); }
                ok_ = false; return json();
            }
            if (c == 'n') {
                if (src.compare(pos_, 4, "null") == 0) { pos_ += 4; return json(nullptr); }
                ok_ = false; return json();
            }
            if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) return parse_number();
            ok_ = false;
            return json();
        }

        std::string parse_string() {
            if (pos_ >= src.size() || src[pos_] != '"') { ok_ = false; return ""; }
            ++pos_;
            std::string out;
            while (pos_ < src.size()) {
                char c = src[pos_++];
                if (c == '"') return out;
                if (c == '\\') {
                    if (pos_ >= src.size()) { ok_ = false; return ""; }
                    char esc = src[pos_++];
                    switch (esc) {
                        case '"': out.push_back('"'); break;
                        case '\\': out.push_back('\\'); break;
                        case '/': out.push_back('/'); break;
                        case 'b': out.push_back('\b'); break;
                        case 'f': out.push_back('\f'); break;
                        case 'n': out.push_back('\n'); break;
                        case 'r': out.push_back('\r'); break;
                        case 't': out.push_back('\t'); break;
                        case 'u': {
                            if (pos_ + 4 > src.size()) { ok_ = false; return ""; }
                            unsigned int cp = 0;
                            for (int i = 0; i < 4; ++i) {
                                char hc = src[pos_++];
                                cp <<= 4;
                                if (hc >= '0' && hc <= '9') cp |= static_cast<unsigned int>(hc - '0');
                                else if (hc >= 'a' && hc <= 'f') cp |= static_cast<unsigned int>(hc - 'a' + 10);
                                else if (hc >= 'A' && hc <= 'F') cp |= static_cast<unsigned int>(hc - 'A' + 10);
                                else { ok_ = false; return ""; }
                            }
                            if (cp <= 0x7F) {
                                out.push_back(static_cast<char>(cp));
                            } else if (cp <= 0x7FF) {
                                out.push_back(static_cast<char>(0xC0 | ((cp >> 6) & 0x1F)));
                                out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
                            } else {
                                out.push_back(static_cast<char>(0xE0 | ((cp >> 12) & 0x0F)));
                                out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
                                out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
                            }
                            break;
                        }
                        default: ok_ = false; return "";
                    }
                } else {
                    out.push_back(c);
                }
            }
            ok_ = false;
            return "";
        }

        json parse_number() {
            size_t start = pos_;
            bool is_float = false;
            if (src[pos_] == '-') ++pos_;
            while (pos_ < src.size() && std::isdigit(static_cast<unsigned char>(src[pos_]))) ++pos_;
            if (pos_ < src.size() && src[pos_] == '.') {
                is_float = true;
                ++pos_;
                while (pos_ < src.size() && std::isdigit(static_cast<unsigned char>(src[pos_]))) ++pos_;
            }
            if (pos_ < src.size() && (src[pos_] == 'e' || src[pos_] == 'E')) {
                is_float = true;
                ++pos_;
                if (pos_ < src.size() && (src[pos_] == '+' || src[pos_] == '-')) ++pos_;
                while (pos_ < src.size() && std::isdigit(static_cast<unsigned char>(src[pos_]))) ++pos_;
            }
            std::string num_str = src.substr(start, pos_ - start);
            try {
                if (is_float) return json(std::stod(num_str));
                return json(std::stoll(num_str));
            } catch (...) {
                ok_ = false;
                return json();
            }
        }

        json parse_array() {
            ++pos_; // '['
            json arr = json::array();
            skip_ws();
            if (pos_ < src.size() && src[pos_] == ']') {
                ++pos_;
                return arr;
            }
            while (pos_ < src.size()) {
                json elem = parse_value();
                if (!ok_) return json();
                arr.push_back(elem);
                skip_ws();
                if (pos_ < src.size() && src[pos_] == ',') {
                    ++pos_;
                } else if (pos_ < src.size() && src[pos_] == ']') {
                    ++pos_;
                    return arr;
                } else {
                    ok_ = false;
                    return json();
                }
            }
            ok_ = false;
            return json();
        }

        json parse_object() {
            ++pos_; // '{'
            json obj = json::object();
            skip_ws();
            if (pos_ < src.size() && src[pos_] == '}') {
                ++pos_;
                return obj;
            }
            while (pos_ < src.size()) {
                skip_ws();
                std::string k = parse_string();
                if (!ok_) return json();
                skip_ws();
                if (pos_ >= src.size() || src[pos_] != ':') { ok_ = false; return json(); }
                ++pos_;
                json v = parse_value();
                if (!ok_) return json();
                obj[k] = v;
                skip_ws();
                if (pos_ < src.size() && src[pos_] == ',') {
                    ++pos_;
                } else if (pos_ < src.size() && src[pos_] == '}') {
                    ++pos_;
                    return obj;
                } else {
                    ok_ = false;
                    return json();
                }
            }
            ok_ = false;
            return json();
        }
    };
};

} // namespace nlohmann
