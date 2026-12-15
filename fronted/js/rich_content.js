window.sanitizeRichContent = function sanitizeRichContent(value, allowImages = false) {
    const allowedTags = new Set([
        "P", "BR", "H1", "H2", "H3", "H4", "H5", "H6", "STRONG", "B",
        "EM", "I", "U", "S", "UL", "OL", "LI", "BLOCKQUOTE", "A",
        "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "HR", "PRE", "CODE"
    ]);
    if (allowImages) allowedTags.add("IMG");

    const parsed = new DOMParser().parseFromString(String(value ?? ""), "text/html");
    const elements = [...parsed.body.querySelectorAll("*")];

    for (const element of elements) {
        if (!element.isConnected) continue;
        if (!allowedTags.has(element.tagName)) {
            element.remove();
            continue;
        }

        const allowedAttributes = {
            A: new Set(["href", "title", "target"]),
            IMG: new Set(["src", "alt", "title", "width", "height"]),
            TH: new Set(["colspan", "rowspan"]),
            TD: new Set(["colspan", "rowspan"])
        }[element.tagName] || new Set();

        for (const attribute of [...element.attributes]) {
            if (!allowedAttributes.has(attribute.name.toLowerCase())) {
                element.removeAttribute(attribute.name);
            }
        }

        if (element.tagName === "A" || element.tagName === "IMG") {
            const urlAttribute = element.tagName === "A" ? "href" : "src";
            const rawURL = element.getAttribute(urlAttribute);
            if (rawURL) {
                try {
                    const url = new URL(rawURL, window.location.origin);
                    const allowedProtocols = element.tagName === "A"
                        ? ["http:", "https:", "mailto:"]
                        : ["http:", "https:"];
                    if (!allowedProtocols.includes(url.protocol)) {
                        element.removeAttribute(urlAttribute);
                    } else {
                        element.setAttribute(urlAttribute, url.href);
                    }
                } catch {
                    element.removeAttribute(urlAttribute);
                }
            }
        }

        if (element.tagName === "A" && element.getAttribute("target") === "_blank") {
            element.setAttribute("rel", "noopener noreferrer");
        } else if (element.tagName === "A") {
            element.removeAttribute("target");
        }

        for (const dimension of ["width", "height", "colspan", "rowspan"]) {
            if (element.hasAttribute(dimension) &&
                !/^\d{1,4}$/.test(element.getAttribute(dimension))) {
                element.removeAttribute(dimension);
            }
        }
    }

    return parsed.body.innerHTML;
};
