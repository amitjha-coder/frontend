import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import {
  apiFetch,
  createCustomerAddress,
  deleteCustomerAddress,
  fetchCustomerAddresses,
  selectDefaultCustomerAddress,
  updateCustomerAddress,
} from "@/lib/api";
import { shopifyStorefrontFetch, CUSTOMER_UPDATE_MUTATION } from "@/lib/shopify-client";
import { updateUser } from "@/redux/features/user/userSlice";
import { checkPincodeDeliverability } from "./usePincodeDeliverability";
import { addressKey, sameAddressId } from "@/lib/checkout/address-helpers";

/** Id of the address just added: new in the list, else the one matching the form. */
function findAddedAddressId(payload, previousAddresses, form) {
  const list = payload?.addresses || [];
  // previousAddresses = null: no "before" list, match on the form only.
  if (previousAddresses) {
    const before = new Set(previousAddresses.map((address) => addressKey(address.id)));
    const added = list.find((address) => !before.has(addressKey(address.id)));
    if (added) return added.id;
  }
  const zip = String(form?.zip || "").trim();
  const line1 = String(form?.address1 || "").trim().toLowerCase();
  const match = list.find(
    (address) => String(address.zip || "").trim() === zip && String(address.address1 || "").trim().toLowerCase() === line1
  );
  return match?.id || "";
}

/**
 * Owns the customer's saved-address list plus the currently selected one.
 * Mirrors the profile-sync behavior that used to live inline in the
 * shipping page: first/last name, phone and email get pushed back to the
 * customer profile whenever the customer only has 0-1 saved addresses, so
 * their account stays in sync with their one "real" address.
 */
export function useCustomerAddresses({ accessToken, user }) {
  const dispatch = useDispatch();
  const [addresses, setAddresses] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [loadingAddresses, setLoadingAddresses] = useState(true);

  // `preferredId`: the address the shopper just picked, added or edited. It
  // stays selected even when Shopify still reports another one as default
  // (otherwise the page jumps back to the old address).
  const applyAddressPayload = useCallback((payload, preferredId = "") => {
    // isDefault from the backend compares the token-carrying ids, so it is
    // always false: work it out here on the stable part of the id.
    const list = (payload.addresses || []).map((address) => ({
      ...address,
      isDefault: sameAddressId(address.id, payload.defaultAddressId),
    }));
    setAddresses(list);
    setCustomer(payload.customer || null);

    const preferred = preferredId ? list.find((address) => sameAddressId(address.id, preferredId)) : null;
    const nextSelected = preferred || list.find((address) => address.isDefault) || list[0] || null;
    const nextSelectedId = nextSelected?.id || "";
    setSelectedAddressId(nextSelectedId);

    if (typeof window !== "undefined") {
      const currentAddress = nextSelected;
      window.localStorage.setItem(
        "checkoutShippingAddress",
        JSON.stringify({
          customer: payload.customer || null,
          address: currentAddress,
        })
      );
    }

    return payload;
  }, []);

  const loadAddresses = useCallback(async () => {
    try {
      setLoadingAddresses(true);
      if (!accessToken || accessToken.startsWith("simulated_")) {
        applyAddressPayload({ addresses: [], customer: null });
        return;
      }
      applyAddressPayload(await fetchCustomerAddresses(accessToken));
    } catch (error) {
      toast.error(error.message || "Unable to load saved addresses");
    } finally {
      setLoadingAddresses(false);
    }
  }, [accessToken, applyAddressPayload]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  // Only sync the account profile when the customer effectively has a
  // single address on file — with multiple addresses there's no longer one
  // obvious "the" address to mirror onto the profile.
  const syncProfile = useCallback(
    async (form) => {
      if (!accessToken || accessToken.startsWith("simulated_")) return;
      try {
        const profileUpdate = {};

        // Sync full profile (name, phone) only if they have 0-1 addresses
        if (addresses.length <= 1) {
          profileUpdate.firstName = form.firstName;
          profileUpdate.lastName = form.lastName;
          profileUpdate.phone = form.phone;
        }

        // Always sync email if provided and valid
        if (form.email && form.email.trim() !== "") {
          profileUpdate.email = form.email.trim();
        }

        if (Object.keys(profileUpdate).length === 0) return;

        await Promise.all([
          apiFetch("/api/customer/profile", {
            method: "PATCH",
            body: JSON.stringify(profileUpdate),
          }),
          shopifyStorefrontFetch(CUSTOMER_UPDATE_MUTATION, {
            customerAccessToken: accessToken,
            customer: profileUpdate,
          }),
        ]);
        dispatch(updateUser(profileUpdate));
      } catch (syncErr) {
        console.warn("[useCustomerAddresses] Failed to sync profile:", syncErr);
      }
    },
    [accessToken, addresses.length, dispatch]
  );

  const createAddress = useCallback(
    async (form, { makeDefault = false } = {}) => {
      const cleanPhone = (form.phone || "").replace(/\D/g, "");
      if (!cleanPhone) {
        throw new Error("Phone number is required");
      }
      if (cleanPhone.length !== 10) {
        throw new Error("Phone number must be exactly 10 digits");
      }
      if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
        throw new Error("Please enter a valid 10-digit Indian mobile number");
      }

      const deliverable = await checkPincodeDeliverability(form.zip?.trim());
      if (!deliverable) {
        throw new Error("We are not delivering product on this address");
      }

      const { email: _formEmail, gstin: _formGstin, ...addressToSave } = form;
      addressToSave.phone = cleanPhone;
      if (form.gstin) {
        addressToSave.company = addressToSave.company 
          ? `${addressToSave.company} - GSTIN: ${form.gstin}`
          : `GSTIN: ${form.gstin}`;
      }
      try {
        const payload = await createCustomerAddress({ address: addressToSave, makeDefault }, accessToken);
        applyAddressPayload(payload, findAddedAddressId(payload, addresses, addressToSave));
        await syncProfile({ ...form, phone: cleanPhone });
        return payload;
      } catch (err) {
        if (err.message && err.message.toLowerCase().includes("address already exists")) {
          const fresh = await fetchCustomerAddresses(accessToken);
          applyAddressPayload(fresh, findAddedAddressId(fresh, null, addressToSave));
          return fresh;
        }
        throw err;
      }
    },
    [accessToken, addresses, applyAddressPayload, syncProfile]
  );

  const updateAddress = useCallback(
    async (addressId, form, { makeDefault = false } = {}) => {
      const cleanPhone = (form.phone || "").replace(/\D/g, "");
      if (!cleanPhone) {
        throw new Error("Phone number is required");
      }
      if (cleanPhone.length !== 10) {
        throw new Error("Phone number must be exactly 10 digits");
      }
      if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
        throw new Error("Please enter a valid 10-digit Indian mobile number");
      }

      const deliverable = await checkPincodeDeliverability(form.zip?.trim());
      if (!deliverable) {
        throw new Error("We are not delivering product on this address");
      }

      const { email: _formEmail, gstin: _formGstin, ...addressToSave } = form;
      addressToSave.phone = cleanPhone;
      if (form.gstin) {
        addressToSave.company = addressToSave.company 
          ? `${addressToSave.company} - GSTIN: ${form.gstin}`
          : `GSTIN: ${form.gstin}`;
      }
      try {
        const payload = await updateCustomerAddress({ addressId, address: addressToSave, makeDefault }, accessToken);
        applyAddressPayload(payload, addressId);
        await syncProfile({ ...form, phone: cleanPhone });
        return payload;
      } catch (err) {
        if (err.message && err.message.toLowerCase().includes("address already exists")) {
          const fresh = await fetchCustomerAddresses(accessToken);
          applyAddressPayload(fresh, addressId);
          return fresh;
        }
        throw err;
      }
    },
    [accessToken, applyAddressPayload, syncProfile]
  );

  const selectAddress = useCallback(
    async (addressId) => {
      const addressToSelect = addresses.find((a) => sameAddressId(a.id, addressId));
      if (addressToSelect?.isDefault) {
        toast.info("This address is already default");
        setSelectedAddressId(addressId);
        return;
      }

      setSelectedAddressId(addressId);
      try {
        applyAddressPayload(await selectDefaultCustomerAddress(addressId, accessToken), addressId);

        if (addressToSelect && accessToken && !accessToken.startsWith("simulated_") && addresses.length <= 1) {
          try {
            const profileUpdate = {
              firstName: addressToSelect.firstName,
              lastName: addressToSelect.lastName,
              phone: addressToSelect.phone,
              email: customer?.email || user?.email || "",
            };
            await Promise.all([
              apiFetch("/api/customer/profile", {
                method: "PATCH",
                body: JSON.stringify(profileUpdate),
              }),
              shopifyStorefrontFetch(CUSTOMER_UPDATE_MUTATION, {
                customerAccessToken: accessToken,
                customer: profileUpdate,
              }),
            ]);
            dispatch(updateUser(profileUpdate));
          } catch (syncErr) {
            console.warn("[useCustomerAddresses] Failed to sync selected address name with profile:", syncErr);
          }
        }
      } catch (error) {
        toast.error(error.message || "Unable to select address");
        loadAddresses();
      }
    },
    [accessToken, addresses, customer, user, dispatch, applyAddressPayload, loadAddresses]
  );

  const deleteAddress = useCallback(
    async (addressId) => {
      const addressToDelete = addresses.find((a) => sameAddressId(a.id, addressId));
      if (addressToDelete?.isDefault) {
        toast.error("You cannot delete default address");
        return;
      }
      try {
        applyAddressPayload(await deleteCustomerAddress(addressId, accessToken), selectedAddressId);
        toast.success("Address removed");
      } catch (error) {
        toast.error(error.message || "Unable to remove address");
      }
    },
    [accessToken, addresses, selectedAddressId, applyAddressPayload]
  );

  useEffect(() => {
    if (addresses.length > 0 && (!selectedAddressId || !addresses.some((a) => sameAddressId(a.id, selectedAddressId)))) {
      const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];
      if (defaultAddr) {
        setSelectedAddressId(defaultAddr.id);
      }
    }
  }, [addresses, selectedAddressId]);

  const selectedAddress = useMemo(() => {
    if (!addresses || addresses.length === 0) return null;
    return (
      addresses.find((a) => sameAddressId(a.id, selectedAddressId)) ||
      addresses.find((a) => a.isDefault) ||
      addresses[0] ||
      null
    );
  }, [addresses, selectedAddressId]);

  return {
    addresses,
    customer,
    selectedAddressId,
    setSelectedAddressId,
    selectedAddress,
    hasSavedAddresses: addresses.length > 0,
    loadingAddresses,
    loadAddresses,
    createAddress,
    updateAddress,
    selectAddress,
    deleteAddress,
  };
}
