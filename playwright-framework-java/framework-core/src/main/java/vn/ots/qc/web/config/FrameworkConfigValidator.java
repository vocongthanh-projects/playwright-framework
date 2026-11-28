package vn.ots.qc.web.config;

import vn.ots.qc.web.browser.BrowserTarget;
import vn.ots.qc.web.browser.DeviceProfile;

import java.net.URI;
import java.nio.file.Files;
import java.util.Locale;

/** Validates a complete execution configuration before Playwright is started. */
public final class FrameworkConfigValidator {
    private FrameworkConfigValidator() {
    }

    public static void validate(FrameworkConfig config, BrowserTarget target) {
        positive(config.defaultTimeout().toMillis(), "timeout.default");
        positive(config.navigationTimeout().toMillis(), "timeout.navigation");
        positive(config.getInt("locator.resolve.timeout"), "locator.resolve.timeout");
        nonNegative(config.getDouble("browser.slow-motion", 0), "browser.slow-motion");
        config.optionalPath("browser.executable-path").ifPresent(path -> {
            if (!Files.isExecutable(path)) {
                throw new ConfigurationException("Browser executable is not executable: " + path);
            }
        });
        if (target.deviceName().isBlank()) {
            positive(config.getInt("context.viewport.width"), "context.viewport.width");
            positive(config.getInt("context.viewport.height"), "context.viewport.height");
        } else {
            DeviceProfile.from(config, target);
        }
        if (config.getBoolean("navigation.enabled")) {
            validateBaseUrl(config.required("navigation.base-url"));
        }
        if (config.getBoolean("storage-state.enabled")) {
            config.required("storage-state.path");
            nonNegative(config.getLong("storage-state.ttl-minutes", 60), "storage-state.ttl-minutes");
        }
        if (config.getBoolean("video.enabled")) {
            config.required("video.directory");
            positive(config.getInt("video.width"), "video.width");
            positive(config.getInt("video.height"), "video.height");
        }
    }

    private static void validateBaseUrl(String rawUrl) {
        if (rawUrl.toLowerCase(Locale.ROOT).contains("replace-me")) {
            throw new ConfigurationException("navigation.base-url still contains an unreplaced placeholder");
        }
        final URI uri;
        try {
            uri = URI.create(rawUrl);
        } catch (IllegalArgumentException exception) {
            throw new ConfigurationException("navigation.base-url is not a valid URI: " + rawUrl, exception);
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https")) {
            throw new ConfigurationException("navigation.base-url must use http or https scheme");
        }
        if (uri.getHost() == null || uri.getHost().isBlank()) {
            throw new ConfigurationException("navigation.base-url must specify a valid host");
        }
        if (uri.getRawUserInfo() != null && !uri.getRawUserInfo().isBlank()) {
            throw new ConfigurationException("navigation.base-url must not embed credentials in URI");
        }
    }

    private static void positive(long value, String key) {
        if (value <= 0) {
            throw new ConfigurationException("Setting " + key + " must be greater than zero");
        }
    }

    private static void nonNegative(double value, String key) {
        if (value < 0) {
            throw new ConfigurationException("Setting " + key + " must not be negative");
        }
    }
}
