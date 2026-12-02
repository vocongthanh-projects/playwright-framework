package vn.ots.qc.web.page;

import com.microsoft.playwright.Page;
import java.util.Objects;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import vn.ots.qc.web.config.FrameworkConfig;
import vn.ots.qc.web.interaction.ElementActions;
import vn.ots.qc.web.locator.LocatorDefinition;
import vn.ots.qc.web.locator.ResolvedLocator;

/** Shared base for application-owned page objects with structured step logging. */
public abstract class BasePage {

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
}
