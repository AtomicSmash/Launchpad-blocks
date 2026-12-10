/**
 * The following JavaScript is loaded on the front end of the site when your block is present.
 */
import {
	autoUpdate,
	computePosition,
	shift,
	limitShift,
	offset,
	size,
	arrow,
} from "@floating-ui/dom";
import { applyFilters } from "@wordpress/hooks";
import {
	getPixelNumber,
	getTimeInMilliseconds,
} from "@launchpadBlocks/helpers";

class Navigation {
	public element: HTMLElementTagNameMap["nav"];
	private subMenus: NavigationSubMenu[] = [];
	private navigationParent: HTMLElement;
	private trigger: HTMLButtonElement;
	public navigationContent: HTMLDivElement;
	public overlay: HTMLDivElement;
	private closeTimeout: NodeJS.Timeout | null = null;
	private fullMenuWidth = 0;
	private debounceResizeTimeout: undefined | ReturnType<typeof setTimeout> =
		undefined;
	public hasOpenSubMenu = false;
	public navListHeight = 0;
	private windowWidth: number | null = null;
	public subMenuClickedOpen: string | null = null;

	constructor() {
		const navigation = document.querySelector<HTMLDivElement>(
			"[data-launchpad-navigation]",
		);
		if (!navigation) {
			throw new Error("Unable to find the navigation element.");
		}
		this.element = navigation;
		if (
			this.element.parentElement!.classList.contains("wp-block-template-part")
		) {
			this.element.parentElement!.replaceWith(this.element);
		}
		const navigationParent = this.element.parentElement;
		if (!navigationParent) {
			throw new Error(
				"Unable to find the element which contains the navigation block.",
			);
		}
		this.navigationParent = navigationParent;
		const trigger = this.element.querySelector<HTMLButtonElement>(
			`button[data-navigation-content-toggle]`,
		);
		if (!trigger) {
			throw new Error("Unable to determine the menu's trigger button.");
		}
		this.trigger = trigger;
		const navigationContent = this.element.querySelector<HTMLDivElement>(
			`[data-navigation-content]`,
		);
		if (!navigationContent) {
			throw new Error("Unable to determine the navigations content element.");
		}
		this.navigationContent = navigationContent;

		if (!document.querySelector("div.site-overlay")) {
			const overlay = document.createElement("div");
			overlay.classList.add("site-overlay");
			overlay.hidden = true;
			document.body.insertBefore(overlay, document.body.firstChild);
		}

		this.overlay = document.querySelector("div.site-overlay") as HTMLDivElement; // Will definitely exist because we just created it if it didn't.

		if (document.readyState === "complete") {
			this.initialiseMenu();
		} else {
			document.addEventListener("readystatechange", () => {
				if (document.readyState === "complete") {
					this.initialiseMenu();
				}
			});
		}
		window.addEventListener("load", () => {
			const initialFullMenuWidth = this.fullMenuWidth;
			const isCurrentlyHidden = this.navigationContent.hidden;
			this.navigationContent.classList.add("checking-menu-width");
			this.navigationContent.hidden = false;
			this.fullMenuWidth = this.navigationContent.scrollWidth;
			this.navigationContent.hidden = isCurrentlyHidden;
			this.navigationContent.classList.remove("checking-menu-width");

			if (initialFullMenuWidth !== this.fullMenuWidth) {
				this.recalculateIfContentIsCollapsed();
			}
		});
		window.addEventListener("resize", () => {
			clearTimeout(this.debounceResizeTimeout);
			this.debounceResizeTimeout = setTimeout(() => {
				this.recalculateIfContentIsCollapsed();
			}, 100);
		});
		this.trigger.addEventListener("click", () => {
			this.toggleCollapsedMenu();
		});
		this.overlay.addEventListener("click", () => {
			if (!this.isMenuCollapsed()) {
				this.closeAllSubMenus();
			}
		});
	}
	private initialiseMenu() {
		this.fullMenuWidth = this.navigationContent.scrollWidth;
		this.recalculateIfContentIsCollapsed();
		const subMenus = this.element.querySelectorAll<HTMLLIElement>(
			"li[data-navigation-sub-menu]",
		);
		for (const subMenu of subMenus) {
			this.subMenus.push(new NavigationSubMenu(subMenu, this));
		}
		this.element.classList.remove("menu-js-loading");
	}
	public isMenuCollapsed() {
		return this.element.dataset.isMenuCollapsed === "collapsed";
	}
	public isMenuOpen() {
		return this.element.dataset.state === "open";
	}

	public openCollapsedMenu() {
		if (!this.isMenuCollapsed() || this.isMenuOpen()) {
			return;
		}

		if (this.closeTimeout) {
			clearTimeout(this.closeTimeout);
		}
		this.navigationContent.hidden = false;
		this.overlay.hidden = false;
		// Set timeout is used to push these changes to the next tick so the transition occurs as expected.
		setTimeout(() => {
			this.element.dataset.state = "open";
			this.trigger.dataset.state = "open";
			this.trigger.setAttribute("aria-expanded", "true");
			this.navigationContent.dataset.state = "open";
			document.body.classList.add("menu-is-open");
			const navList = this.navigationContent.querySelector<HTMLElement>(
				":scope > .wp-block-launchpad-blocks-nav-list",
			)!;
			navList.style.height = `${navList.clientHeight}px`;
			this.navListHeight = navList.clientHeight;
		}, 1);
	}
	public closeCollapsedMenu() {
		if (!this.isMenuCollapsed() || !this.isMenuOpen()) {
			return;
		}
		this.closeAllSubMenus();
		document.body.classList.remove("menu-is-open");

		this.element.dataset.state = "closed";
		this.trigger.dataset.state = "closed";
		this.trigger.setAttribute("aria-expanded", "false");
		this.navigationContent.dataset.state = "closed";

		const navigationMenuOpenCloseTiming = getTimeInMilliseconds(
			getComputedStyle(this.element).getPropertyValue(
				"--navigation-menu-open-close-timing",
			),
		);
		this.closeTimeout = setTimeout(() => {
			if (this.isMenuCollapsed()) {
				this.navigationContent.hidden = true;
			}
			this.overlay.hidden = true;
		}, navigationMenuOpenCloseTiming);
	}
	public toggleCollapsedMenu() {
		if (this.isMenuOpen()) {
			this.closeCollapsedMenu();
		} else {
			this.openCollapsedMenu();
		}
	}
	public getAvailableMenuSpace() {
		const isCurrentlyCollapsed = this.isMenuCollapsed();
		this.element.dataset.isMenuCollapsed = "expanded";
		let otherElementsCount = 0;
		let otherElementsWidths = 0;
		for (const element of this.navigationParent.children) {
			if (element === this.element) {
				continue;
			}
			otherElementsWidths += element.clientWidth;
			otherElementsCount++;
		}
		const availableSpace =
			this.navigationParent.clientWidth -
			(getPixelNumber(
				getComputedStyle(this.navigationParent).getPropertyValue(
					"padding-left",
				),
			) +
				getPixelNumber(
					getComputedStyle(this.navigationParent).getPropertyValue(
						"padding-right",
					),
				) +
				getPixelNumber(
					getComputedStyle(this.navigationParent).getPropertyValue(
						"column-gap",
					),
				) *
					otherElementsCount +
				otherElementsWidths);
		this.element.style.flexGrow = "";
		if (isCurrentlyCollapsed) {
			this.element.dataset.isMenuCollapsed = "collapsed";
		}
		return availableSpace;
	}
	public recalculateIfContentIsCollapsed() {
		if (this.windowWidth !== null && this.windowWidth === window.innerWidth) {
			return;
		}
		this.windowWidth = window.innerWidth;
		this.closeCollapsedMenu();
		this.closeAllSubMenus();
		this.element.classList.add("menu-js-loading");
		const availableMenuSpace = this.getAvailableMenuSpace();
		const shouldCollapseMenu = this.fullMenuWidth >= availableMenuSpace;
		this.element.dataset.isMenuCollapsed = shouldCollapseMenu
			? "collapsed"
			: "expanded";
		this.navigationContent.hidden = shouldCollapseMenu;
		this.resetSubMenus();

		const navList = this.navigationContent.querySelector<HTMLElement>(
			":scope > .wp-block-launchpad-blocks-nav-list",
		)!;
		navList.style.height = "";

		this.element.classList.remove("menu-js-loading");
		document.body.style.setProperty(
			"--header-height",
			`${document.querySelector(".site-header")!.clientHeight}px`,
		);
	}
	public closeAllSubMenus(switching = false) {
		for (const subMenu of this.subMenus) {
			if (subMenu.isSubMenuShown()) {
				subMenu.closeSubMenu(switching);
			}
		}
	}
	public resetSubMenus() {
		for (const subMenu of this.subMenus) {
			subMenu.reset();
		}
	}
}

const SHIFT_PADDING_DEFAULT = 0;
class NavigationSubMenu {
	private parentNavigation: Navigation;
	private subMenu: HTMLLIElement;
	private subMenuIsChild: boolean;
	private trigger: HTMLButtonElement;
	private subMenuId: string;
	private subMenuContent: HTMLDivElement;
	private subMenuArrow: HTMLDivElement;
	private backButton: HTMLButtonElement | null = null;
	private closeTimeout: NodeJS.Timeout | null = null;
	private cleanup: (() => void) | null = null;
	public parentSubMenuHeight = 0;
	private shiftPadding:
		| number
		| Partial<{
				top: number;
				right: number;
				bottom: number;
				left: number;
		  }> = SHIFT_PADDING_DEFAULT;
	private shouldOpenExpandedSubmenuOnHover = false;

	constructor(subMenu: HTMLLIElement, parentNavigation: Navigation) {
		this.subMenu = subMenu;
		this.parentNavigation = parentNavigation;
		this.shouldOpenExpandedSubmenuOnHover =
			this.parentNavigation.element.dataset.openExpandedSubmenuOnHover ===
			"true";

		this.subMenuIsChild =
			this.subMenu.closest(".menu-group-list-item-submenu") !== null;

		const trigger = this.subMenu.querySelector<HTMLButtonElement>(
			`button[data-navigation-sub-menu-toggle]`,
		);
		if (!trigger) {
			throw new Error("Unable to determine the sub menu's trigger button.");
		}
		this.trigger = trigger;
		const subMenuContent = this.subMenu.querySelector<HTMLDivElement>(
			`div[data-navigation-sub-menu-content]`,
		);
		if (!subMenuContent) {
			throw new Error("Unable to determine the sub menu's content.");
		}
		this.subMenuContent = subMenuContent;
		this.subMenuId = subMenuContent.id;

		const subMenuArrow = this.subMenuContent.querySelector<HTMLDivElement>(
			`:scope > div[data-navigation-sub-menu-arrow]`,
		);
		if (!subMenuArrow) {
			throw new Error("Unable to determine the sub menu's arrow.");
		}
		this.subMenuArrow = subMenuArrow;

		const shiftPaddingFilteredValue = applyFilters(
			"launchpadBlocks.Navigation.SubmenuShiftPadding",
			SHIFT_PADDING_DEFAULT,
		);
		if (isValidShiftPaddingValue(shiftPaddingFilteredValue)) {
			this.shiftPadding = shiftPaddingFilteredValue;
		}

		this.maybeAddBackButton();

		this.trigger.addEventListener("click", () => {
			if (
				!this.shouldOpenExpandedSubmenuOnHover ||
				this.parentNavigation.isMenuCollapsed()
			) {
				this.toggleSubMenu();
			} else {
				if (this.parentNavigation.subMenuClickedOpen === this.subMenuId) {
					// If this submenu is currently clicked open, close it
					this.parentNavigation.subMenuClickedOpen = null;
					this.closeSubMenu();
				} else if (this.parentNavigation.subMenuClickedOpen === null) {
					// If no submenu is clicked open, mark it as clicked open
					this.parentNavigation.subMenuClickedOpen = this.subMenuId;
					if (!this.isSubMenuShown()) {
						// If not opened by hover already (e.g. clicked with keyboard), open it
						this.openSubMenu();
					}
				} else {
					// If a submenu other than this one is open, switch to this one
					this.parentNavigation.subMenuClickedOpen = this.subMenuId;
					this.openSubMenu(); // This will close the other submenu
				}
			}
		});
		this.trigger.addEventListener("mouseenter", () => {
			if (
				this.shouldOpenExpandedSubmenuOnHover &&
				this.parentNavigation.isMenuCollapsed() === false &&
				!this.parentNavigation.subMenuClickedOpen
			) {
				this.openSubMenu();
			}
		});
		this.trigger.addEventListener("mouseleave", () => {
			if (
				this.shouldOpenExpandedSubmenuOnHover &&
				!this.parentNavigation.subMenuClickedOpen &&
				this.parentNavigation.isMenuCollapsed() === false
			) {
				this.closeSubMenu();
			}
		});
		this.subMenuContent.addEventListener("mouseenter", () => {
			if (
				this.shouldOpenExpandedSubmenuOnHover &&
				this.parentNavigation.isMenuCollapsed() === false &&
				!this.parentNavigation.subMenuClickedOpen
			) {
				this.openSubMenu();
			}
		});
		this.subMenuContent.addEventListener("mouseleave", () => {
			if (
				this.shouldOpenExpandedSubmenuOnHover &&
				!this.parentNavigation.subMenuClickedOpen &&
				this.parentNavigation.isMenuCollapsed() === false
			) {
				this.closeSubMenu();
			}
		});

		document.addEventListener("keyup", (event) => {
			if (this.isSubMenuShown() && event.key === "Escape") {
				this.parentNavigation.closeAllSubMenus();
				this.parentNavigation.subMenuClickedOpen = null;
			}
		});
	}
	private maybeAddBackButton() {
		if (this.parentNavigation.isMenuCollapsed()) {
			const backButtonTemplate = document.querySelector<HTMLTemplateElement>(
				"template#collapsed-menu-back-button-in-submenu",
			);
			if (!backButtonTemplate) {
				throw new Error(
					"Failed to find collapsed menu submenu back button template.",
				);
			}
			const backButtonFragment = document.importNode(
				backButtonTemplate.content,
				true,
			);
			const backButtonElement =
				backButtonFragment.querySelector<HTMLButtonElement>(
					"button.back-button",
				);
			if (!backButtonElement) {
				throw new Error(
					"Collapsed menu submenu back button template was not in the expected format.",
				);
			}

			backButtonElement.addEventListener("click", () => {
				this.closeSubMenu(true);
			});

			this.subMenuContent.insertBefore(
				backButtonElement,
				this.subMenuContent.firstChild,
			);
			this.backButton = backButtonElement;
		}
	}
	public reset() {
		this.backButton?.remove();
		this.backButton = null;
		if (this.cleanup) {
			this.cleanup();
		}
		this.maybeAddBackButton();
	}
	public isSubMenuShown() {
		return this.subMenu.dataset.state === "open";
	}
	public toggleSubMenu() {
		if (this.isSubMenuShown()) {
			this.closeSubMenu();
		} else {
			this.openSubMenu();
		}
	}
	public closeSubMenu(switching = false) {
		if (!this.isSubMenuShown()) {
			return;
		}
		if (
			!this.parentNavigation.isMenuCollapsed() &&
			!this.subMenuIsChild &&
			!switching
		) {
			this.parentNavigation.hasOpenSubMenu = false;
			document.body.classList.remove("sub-menu-is-open");
		}

		if (this.parentNavigation.isMenuCollapsed() || this.subMenuIsChild) {
			this.subMenuContent.style.height = "";
		}

		this.subMenu.dataset.state = "closed";
		this.trigger.dataset.state = "closed";
		this.trigger.setAttribute("aria-expanded", "false");
		this.subMenuContent.dataset.state = "closed";
		if (this.parentNavigation.isMenuCollapsed() && !this.subMenuIsChild) {
			this.parentNavigation.navigationContent.querySelector<HTMLElement>(
				":scope > .wp-block-launchpad-blocks-nav-list",
			)!.style.height = `${this.parentNavigation.navListHeight}px`;
		}

		const navigationMenuOpenCloseTiming = getTimeInMilliseconds(
			getComputedStyle(this.subMenu).getPropertyValue(
				"--navigation-menu-open-close-timing",
			),
		);
		this.closeTimeout = setTimeout(() => {
			this.subMenuContent.hidden = true;
			if (
				!this.parentNavigation.isMenuCollapsed() &&
				!this.subMenuIsChild &&
				!switching
			) {
				this.parentNavigation.overlay.hidden = true;
			}
			if (this.cleanup) {
				this.cleanup();
			}
		}, navigationMenuOpenCloseTiming);
	}
	public openSubMenu() {
		if (this.isSubMenuShown()) {
			return;
		}
		if (
			this.parentNavigation.hasOpenSubMenu &&
			!this.parentNavigation.isMenuCollapsed() &&
			!this.subMenuIsChild // Don't close the parent sub-menu of a child sub-menu
		) {
			this.parentNavigation.closeAllSubMenus(true);
		}
		if (this.closeTimeout) {
			clearTimeout(this.closeTimeout);
		}
		this.subMenuContent.hidden = false;
		if (
			!this.parentNavigation.isMenuCollapsed() &&
			!this.parentNavigation.hasOpenSubMenu
		) {
			this.parentNavigation.overlay.hidden = false;
		}
		if (!this.parentNavigation.hasOpenSubMenu) {
			this.parentNavigation.hasOpenSubMenu = true;
		}
		// Set timeout is used to push these changes to the next tick so the transition occurs as expected.
		setTimeout(() => {
			this.subMenu.dataset.state = "open";
			this.trigger.dataset.state = "open";
			this.trigger.setAttribute("aria-expanded", "true");
			this.subMenuContent.dataset.state = "open";
			if (!this.parentNavigation.isMenuCollapsed()) {
				document.body.classList.add("sub-menu-is-open");
			}
			if (this.parentNavigation.isMenuCollapsed() || this.subMenuIsChild) {
				this.subMenuContent.style.height = `${this.subMenuContent.scrollHeight}px`;
			}
			if (this.parentNavigation.isMenuCollapsed()) {
				this.parentNavigation.navigationContent.querySelector<HTMLElement>(
					":scope > .wp-block-launchpad-blocks-nav-list",
				)!.style.height = `${this.subMenuContent.clientHeight}px`;
			}
		}, 1);
		if (!this.parentNavigation.isMenuCollapsed() && !this.subMenuIsChild) {
			const stopAutoUpdating = autoUpdate(
				this.trigger,
				this.subMenuContent,
				() => this.updatePopOutPosition(),
			);
			this.cleanup = () => {
				stopAutoUpdating();
				this.subMenuContent.style.left = "";
				this.subMenuContent.style.top = "";
				this.subMenuContent.style.bottom = "";
				this.subMenuContent.style.right = "";
			};
		}
	}
	public updatePopOutPosition() {
		// Get half the arrow box's hypotenuse length
		const floatingOffset =
			Math.sqrt(2 * this.subMenuArrow.offsetWidth ** 2) / 2;

		computePosition(this.trigger, this.subMenuContent, {
			placement: "bottom-start",
			middleware: [
				offset(floatingOffset),
				shift({
					padding: this.shiftPadding,
					limiter: limitShift(),
				}),
				size({
					apply({ availableWidth, availableHeight, elements }) {
						// Change styles, e.g.
						Object.assign(elements.floating.style, {
							maxWidth: `${Math.max(0, availableWidth)}px`,
							maxHeight: `${Math.max(0, availableHeight)}px`,
						});
					},
				}),
				arrow({ element: this.subMenuArrow }),
			],
		})
			.then(({ x, y, placement, middlewareData }) => {
				if (!placement) {
					throw new Error("Error finding placement or middleware data.");
				}
				this.subMenuContent.style.left = `${x}px`;
				this.subMenuContent.style.top = `${y}px`;
				const side = placement.split("-")[0] as
					"top" | "bottom" | "left" | "right";

				const staticSide = {
					top: "bottom",
					right: "left",
					bottom: "top",
					left: "right",
				}[side] as "top" | "bottom" | "left" | "right";

				if (middlewareData.arrow) {
					const { x, y } = middlewareData.arrow;

					this.subMenuArrow.style.left = x != null ? `${x}px` : "";
					this.subMenuArrow.style.top = y != null ? `${y}px` : "";
					this.subMenuArrow.style[staticSide] =
						`-${this.subMenuArrow.offsetWidth / 2}px`;
					this.subMenuArrow.style.transform = `rotate(45deg)`;
				}
			})
			.catch(() => this.closeSubMenu());
	}
}

function isValidShiftPaddingValue(value: unknown): value is
	| number
	| Partial<{
			top: number;
			right: number;
			bottom: number;
			left: number;
	  }> {
	if (typeof value === "number") {
		return true;
	}
	if (typeof value === "object" && value !== null) {
		const { top, bottom, right, left, ...rest } = {
			top: undefined,
			bottom: undefined,
			right: undefined,
			left: undefined,
			...value,
		};
		if (Object.keys(rest).length > 0) {
			console.error(
				`The shift padding object must only contain top, bottom, left and right keys. Found: ${Object.keys(rest).join(",")}`,
			);
			return false;
		}
		if (
			top === undefined &&
			bottom === undefined &&
			right === undefined &&
			left === undefined
		) {
			console.error(
				"Shift padding object must have at least one top, bottom, left or right key with a number. Found none.",
			);
			return false;
		}
		if (top !== undefined && typeof top !== "number") {
			console.error("Shift padding's top key must be a number.");
			return false;
		}
		if (bottom !== undefined && typeof bottom !== "number") {
			console.error("Shift padding's bottom key must be a number.");
			return false;
		}
		if (right !== undefined && typeof right !== "number") {
			console.error("Shift padding's right key must be a number.");
			return false;
		}
		if (left !== undefined && typeof left !== "number") {
			console.error("Shift padding's left key must be a number.");
			return false;
		}
		return true;
	}
	console.error("Shift padding value must be a number or an object.");
	return false;
}

/**
 * Check if an element exists
 *
 * This function is used to initialise JS faster than using the standard dom-ready method.
 * It checks for the element once every 0.1s until the element is found or the timeout is reached.
 * @param element The element selector to search for.
 * @param timeout The timeout value in seconds
 * @returns A promise that resolves to whether the element was found or not
 */
async function checkElementExists(element: string, timeout = Infinity) {
	const startTime = Date.now();
	return new Promise((resolve) => {
		const intervalId = setInterval(() => {
			if (document.querySelector(element)) {
				clearInterval(intervalId);
				resolve(true);
			} else if (Date.now() - startTime >= timeout * 1000) {
				clearInterval(intervalId);
				resolve(false);
			}
		}, 100);
	});
}

checkElementExists("[data-launchpad-navigation]", 1)
	.then((result) => {
		if (result) {
			new Navigation();
		} else {
			console.log("The element does not exist after 1 second(s)");
		}
	})
	.catch((err) => {
		console.error(err);
	});
