package vn.ots.qc.web.page;

import com.microsoft.playwright.Page;
import java.util.Objects;
import java.util.function.BooleanSupplier;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import vn.ots.qc.web.config.FrameworkConfig;
import vn.ots.qc.web.interaction.ElementActions;
import vn.ots.qc.web.locator.LocatorDefinition;
import vn.ots.qc.web.locator.ResolvedLocator;

/** Shared base for application-owned page objects with structured step logging and resilient navigation. */
public abstract class BasePage {

    private static final int DEFAULT_MAX_RELOADS = 3;

    private final Logger logger = LoggerFactory.getLogger(getClass());
    protected final Page page;
    protected final ElementActions actions;
    protected final FrameworkConfig config;

    protected BasePage(Page page, FrameworkConfig config) {
        this.page = page;
        this.config = config;
        this.actions = new ElementActions(page, config);
    }

    protected ResolvedLocator locate(LocatorDefinition definition) {
        return actions.resolve(definition);
    }

    protected void step(String description, Runnable body) {
        Objects.requireNonNull(description, "description must not be null");
        Objects.requireNonNull(body, "body must not be null");
        logger.info("{}: {}", getClass().getSimpleName(), description);
        body.run();
    }

    protected <T> T step(String description, Supplier<T> body) {
        Objects.requireNonNull(description, "description must not be null");
        Objects.requireNonNull(body, "body must not be null");
        logger.info("{}: {}", getClass().getSimpleName(), description);
        return body.get();
    }

    /**
     * Opens a Web URL and verifies that {@code readyLocator} becomes visible, recovering from hung
     * loads via up to 3 automatic {@code page.reload()} attempts before failing.
     */
    protected void gotoUntilReady(String targetUrl, LocatorDefinition readyLocator) {
        Objects.requireNonNull(readyLocator, "readyLocator must not be null");
        gotoUntilReady(targetUrl, () -> actions.resolve(readyLocator), DEFAULT_MAX_RELOADS);
    }

    /**
     * Opens a Web URL and verifies destination readiness via {@code readyCheck}, recovering from hung
     * loads via up to {@code maxReloads} automatic {@code page.reload()} attempts before failing.
     */
    protected void gotoUntilReady(String targetUrl, Runnable readyCheck, int maxReloads) {
        Objects.requireNonNull(targetUrl, "targetUrl must not be null");
        Objects.requireNonNull(readyCheck, "readyCheck must not be null");
        if (maxReloads < 0) {
            throw new IllegalArgumentException("maxReloads must be >= 0");
        }
        step("goto \"" + targetUrl + "\" (auto-reload recovery up to " + maxReloads + "x)", () -> {
            RuntimeException lastError;
            try {
                page.navigate(targetUrl);
                readyCheck.run();
                return;
            } catch (RuntimeException ex) {
                lastError = ex;
            }

            for (int attempt = 1; attempt <= maxReloads; attempt++) {
                try {
                    logger.warn("{}: recovering page \"{}\" via reload {}/{}",
                            getClass().getSimpleName(), targetUrl, attempt, maxReloads);
                    if ("about:blank".equals(page.url())) {
                        page.navigate(targetUrl);
                    } else {
                        page.reload();
                    }
                    readyCheck.run();
                    return;
                } catch (RuntimeException ex) {
                    lastError = ex;
                }
            }

            throw new IllegalStateException(String.format(
                    "[NAVIGATION_TIMEOUT_AFTER_RELOADS] Page \"%s\" did not become ready after initial navigation + %d reload attempts (current URL: \"%s\"). Consider reducing concurrent CI workers or ask DevOps to inspect runner/target server resource saturation (CPU/OOM). Cause: %s",
                    targetUrl, maxReloads, page.url(), lastError.getMessage()), lastError);
        });
    }

    /**
     * Executes a click-triggered Web route transition and verifies {@code readyLocator}, recovering
     * from hung transitions via up to 3 automatic {@code page.reload()} attempts.
     */
    protected void transitionUntilReady(String description, Runnable trigger, LocatorDefinition readyLocator) {
        Objects.requireNonNull(readyLocator, "readyLocator must not be null");
        transitionUntilReady(description, trigger, () -> actions.resolve(readyLocator), DEFAULT_MAX_RELOADS, null);
    }

    /**
     * Executes a click-triggered Web route transition and verifies {@code readyCheck}, recovering
     * from hung transitions via up to {@code maxReloads} automatic {@code page.reload()} attempts.
     */
    protected void transitionUntilReady(
            String description,
            Runnable trigger,
            Runnable readyCheck,
            int maxReloads,
            BooleanSupplier abortReloadIf) {
        Objects.requireNonNull(description, "description must not be null");
        Objects.requireNonNull(trigger, "trigger must not be null");
        Objects.requireNonNull(readyCheck, "readyCheck must not be null");
        if (maxReloads < 0) {
            throw new IllegalArgumentException("maxReloads must be >= 0");
        }
        step(description + " (auto-reload recovery up to " + maxReloads + "x)", () -> {
            String originUrl = page.url();
            RuntimeException lastError;
            try {
                trigger.run();
                readyCheck.run();
                return;
            } catch (RuntimeException ex) {
                lastError = ex;
            }

            for (int attempt = 1; attempt <= maxReloads; attempt++) {
                if (abortReloadIf != null && abortReloadIf.getAsBoolean()) {
                    throw lastError;
                }
                try {
                    logger.warn("{}: recovering transition \"{}\" via reload {}/{}",
                            getClass().getSimpleName(), description, attempt, maxReloads);
                    page.reload();
                    if (Objects.equals(page.url(), originUrl)) {
                        trigger.run();
                    }
                    readyCheck.run();
                    return;
                } catch (RuntimeException ex) {
                    lastError = ex;
                }
            }

            throw new IllegalStateException(String.format(
                    "[NAVIGATION_TIMEOUT_AFTER_RELOADS] Route transition \"%s\" did not become ready after initial trigger + %d reload attempts (origin URL: \"%s\", current URL: \"%s\"). Consider reducing concurrent CI workers or ask DevOps to inspect runner/target server resource saturation (CPU/OOM). Cause: %s",
                    description, maxReloads, originUrl, page.url(), lastError.getMessage()), lastError);
        });
    }
}
